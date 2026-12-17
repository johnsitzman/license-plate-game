/*
 * The License Plate Game: a license plate spotting game.
 * Plain JavaScript, no dependencies, works fully offline.
 *
 * The file has two parts:
 *   1. Core: pure functions (plate data, name matching, share-link codec,
 *      merge, storage, stats, QR code generator). Exposed as window.PlateCore
 *      so tests.html can exercise them.
 *   2. UI: only runs in a real page (skipped when window.PLATE_TEST_MODE is set).
 */
(function (root) {
  'use strict';

  /* =====================================================================
   * 1. CORE
   * ===================================================================== */

  const APP_VERSION = '2.2.0';
  const SCHEMA_VERSION = 2;
  const STORAGE_KEY = 'plateSpotter.state';
  const MILESTONES = [10, 25, 50];

  // IMPORTANT: the position of each plate in this array is used by share links.
  // Never reorder or remove entries; only append.
  const PLATE_DATA = [
    ['AL', 'Alabama', 'US', ['bama']],
    ['AK', 'Alaska', 'US', ['alas']],
    ['AZ', 'Arizona', 'US', ['ariz']],
    ['AR', 'Arkansas', 'US', ['ark']],
    ['CA', 'California', 'US', ['cali', 'calif', 'cal', 'socal', 'norcal']],
    ['CO', 'Colorado', 'US', ['colo']],
    ['CT', 'Connecticut', 'US', ['conn']],
    ['DE', 'Delaware', 'US', ['del']],
    ['DC', 'District of Columbia', 'US', ['washington dc', 'wash dc', 'washington d c', 'district', 'dist of columbia']],
    ['FL', 'Florida', 'US', ['fla']],
    ['GA', 'Georgia', 'US', []],
    ['HI', 'Hawaii', 'US', []],
    ['ID', 'Idaho', 'US', []],
    ['IL', 'Illinois', 'US', ['ill', 'ills']],
    ['IN', 'Indiana', 'US', ['ind']],
    ['IA', 'Iowa', 'US', []],
    ['KS', 'Kansas', 'US', ['kan', 'kans']],
    ['KY', 'Kentucky', 'US', []],
    ['LA', 'Louisiana', 'US', []],
    ['ME', 'Maine', 'US', []],
    ['MD', 'Maryland', 'US', []],
    ['MA', 'Massachusetts', 'US', ['mass']],
    ['MI', 'Michigan', 'US', ['mich']],
    ['MN', 'Minnesota', 'US', ['minn']],
    ['MS', 'Mississippi', 'US', []],
    ['MO', 'Missouri', 'US', []],
    ['MT', 'Montana', 'US', ['mont']],
    ['NE', 'Nebraska', 'US', ['neb', 'nebr']],
    ['NV', 'Nevada', 'US', ['nev', 'vegas']],
    ['NH', 'New Hampshire', 'US', []],
    ['NJ', 'New Jersey', 'US', ['jersey']],
    ['NM', 'New Mexico', 'US', ['n mex']],
    ['NY', 'New York', 'US', ['nyc', 'new york state']],
    ['NC', 'North Carolina', 'US', ['n carolina', 'no carolina', 'n car']],
    ['ND', 'North Dakota', 'US', ['n dakota', 'n dak', 'no dakota', 'nodak']],
    ['OH', 'Ohio', 'US', []],
    ['OK', 'Oklahoma', 'US', ['okla']],
    ['OR', 'Oregon', 'US', ['ore', 'oreg']],
    ['PA', 'Pennsylvania', 'US', ['penn', 'penna', 'pennsy']],
    ['RI', 'Rhode Island', 'US', ['rhode']],
    ['SC', 'South Carolina', 'US', ['s carolina', 'so carolina', 's car']],
    ['SD', 'South Dakota', 'US', ['s dakota', 's dak', 'so dakota', 'sodak']],
    ['TN', 'Tennessee', 'US', ['tenn']],
    ['TX', 'Texas', 'US', ['tex']],
    ['UT', 'Utah', 'US', []],
    ['VT', 'Vermont', 'US', []],
    ['VA', 'Virginia', 'US', []],
    ['WA', 'Washington', 'US', ['washington state', 'wash state', 'wa state']],
    ['WV', 'West Virginia', 'US', ['w virginia', 'w va', 'west va']],
    ['WI', 'Wisconsin', 'US', ['wis', 'wisc']],
    ['WY', 'Wyoming', 'US', ['wyo']],
    ['ON', 'Ontario', 'Canada', ['ont']],
    ['QC', 'Québec', 'Canada', ['que', 'pq']],
    ['MX', 'Mexico', 'Mexico', ['mex', 'mejico', 'old mexico', 'estados unidos mexicanos']],
  ];

  // Fun facts shown on a plate's detail page: [nickname, capital].
  const PLATE_INFO = {
    AL: ['The Yellowhammer State', 'Montgomery'], AK: ['The Last Frontier', 'Juneau'], AZ: ['The Grand Canyon State', 'Phoenix'],
    AR: ['The Natural State', 'Little Rock'], CA: ['The Golden State', 'Sacramento'], CO: ['The Centennial State', 'Denver'],
    CT: ['The Constitution State', 'Hartford'], DE: ['The First State', 'Dover'], DC: ['The Nation’s Capital', 'Washington'],
    FL: ['The Sunshine State', 'Tallahassee'], GA: ['The Peach State', 'Atlanta'], HI: ['The Aloha State', 'Honolulu'],
    ID: ['The Gem State', 'Boise'], IL: ['The Prairie State', 'Springfield'], IN: ['The Hoosier State', 'Indianapolis'],
    IA: ['The Hawkeye State', 'Des Moines'], KS: ['The Sunflower State', 'Topeka'], KY: ['The Bluegrass State', 'Frankfort'],
    LA: ['The Pelican State', 'Baton Rouge'], ME: ['The Pine Tree State', 'Augusta'], MD: ['The Old Line State', 'Annapolis'],
    MA: ['The Bay State', 'Boston'], MI: ['The Great Lakes State', 'Lansing'], MN: ['The North Star State', 'Saint Paul'],
    MS: ['The Magnolia State', 'Jackson'], MO: ['The Show-Me State', 'Jefferson City'], MT: ['Big Sky Country', 'Helena'],
    NE: ['The Cornhusker State', 'Lincoln'], NV: ['The Silver State', 'Carson City'], NH: ['The Granite State', 'Concord'],
    NJ: ['The Garden State', 'Trenton'], NM: ['The Land of Enchantment', 'Santa Fe'], NY: ['The Empire State', 'Albany'],
    NC: ['The Tar Heel State', 'Raleigh'], ND: ['The Peace Garden State', 'Bismarck'], OH: ['The Buckeye State', 'Columbus'],
    OK: ['The Sooner State', 'Oklahoma City'], OR: ['The Beaver State', 'Salem'], PA: ['The Keystone State', 'Harrisburg'],
    RI: ['The Ocean State', 'Providence'], SC: ['The Palmetto State', 'Columbia'], SD: ['Mount Rushmore State', 'Pierre'],
    TN: ['The Volunteer State', 'Nashville'], TX: ['The Lone Star State', 'Austin'], UT: ['The Beehive State', 'Salt Lake City'],
    VT: ['The Green Mountain State', 'Montpelier'], VA: ['Old Dominion', 'Richmond'], WA: ['The Evergreen State', 'Olympia'],
    WV: ['The Mountain State', 'Charleston'], WI: ['America’s Dairyland', 'Madison'], WY: ['The Equality State', 'Cheyenne'],
    ON: ['Yours to Discover', 'Toronto'], QC: ['Je me souviens', 'Québec City'],
    MX: ['¡Bienvenidos!', 'Mexico City'],
  };

  // Inputs that genuinely mean more than one plate.
  const AMBIGUOUS_ALIASES = {
    wash: ['WA', 'DC'],
    dakota: ['ND', 'SD'],
    dakotas: ['ND', 'SD'],
    carolina: ['NC', 'SC'],
    carolinas: ['NC', 'SC'],
    canada: ['ON', 'QC'],
  };

  /** Lowercase, strip accents and punctuation, collapse spaces. */
  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }
  const compact = (s) => s.replace(/ /g, '');

  const PLATES = PLATE_DATA.map(([abbr, name, country, aliases], index) => {
    const n = norm(name);
    return {
      abbr, name, country, aliases, index,
      norm: n,
      key: compact(n),
      words: n.split(' ').filter((w) => w !== 'of'),
      // Multi-word aliases also take part in prefix matching ("washington d" → DC).
      prefixTerms: [n].concat(aliases.map(norm).filter((a) => a.includes(' '))),
      nickname: PLATE_INFO[abbr][0], capital: PLATE_INFO[abbr][1],
    };
  });
  const TOTAL = PLATES.length;
  const PLATE_BY_ABBR = Object.create(null);
  PLATES.forEach((p) => { PLATE_BY_ABBR[p.abbr] = p; });
  const byName = (a, b) => PLATE_BY_ABBR[a].name.localeCompare(PLATE_BY_ABBR[b].name);
  const SORTED_PLATES = PLATES.slice().sort((a, b) => a.name.localeCompare(b.name));

  // US Census regions (plus Canada) give each plate its color.
  const REGION_OF = Object.create(null);
  Object.entries({
    west: 'AK AZ CA CO HI ID MT NV NM OR UT WA WY',
    midwest: 'IL IN IA KS MI MN MO NE ND OH SD WI',
    south: 'AL AR DE DC FL GA KY LA MD MS NC OK SC TN TX VA WV',
    northeast: 'CT ME MA NH NJ NY PA RI VT',
    canada: 'ON QC',
    mexico: 'MX',
  }).forEach(([r, list]) => list.split(' ').forEach((a) => { REGION_OF[a] = r; }));
  const REGION_LABEL = { west: 'West', midwest: 'Midwest', south: 'South', northeast: 'Northeast', canada: 'Canada', mexico: 'Mexico' };
  const regionOf = (abbr) => REGION_OF[abbr] || 'south';
  /** A colored mini plate. */
  // The app's mascot (the license plate from the icon). Its face follows the game.
  const PAL_INK = '#26215c';
  function pal(mood, cls) {
    const k = 'fill="none" stroke="' + PAL_INK + '" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"';
    const eyes = (rx, ry, gx, gy) => '<ellipse cx="43" cy="37" rx="' + rx + '" ry="' + ry + '" fill="' + PAL_INK + '"/><ellipse cx="77" cy="37" rx="' + rx + '" ry="' + ry + '" fill="' + PAL_INK + '"/>' +
      '<circle cx="' + (43 + gx) + '" cy="' + (37 + gy) + '" r="2.4" fill="#fff"/><circle cx="' + (77 + gx) + '" cy="' + (37 + gy) + '" r="2.4" fill="#fff"/>';
    const cheeks = (y) => '<ellipse cx="29" cy="' + y + '" rx="6" ry="3.4" fill="#ff8fa3" opacity=".85"/><ellipse cx="91" cy="' + y + '" rx="6" ry="3.4" fill="#ff8fa3" opacity=".85"/>';
    let face;
    switch (mood) {
      case 'happy':
        face = '<path d="M37 39Q43 31 49 39" ' + k + '/><path d="M71 39Q77 31 83 39" ' + k + '/>' + cheeks(47) +
          '<path d="M50 47H70Q69 59 60 59Q51 59 50 47Z" fill="' + PAL_INK + '" stroke="' + PAL_INK + '" stroke-width="2" stroke-linejoin="round"/>' +
          '<path d="M54.5 55Q60 51 65.5 55Q64 58.6 60 58.7Q56 58.6 54.5 55Z" fill="#ff6b81"/>';
        break;
      case 'wow':
        face = eyes(7.2, 9, 3, -3.6) + cheeks(49) + '<ellipse cx="60" cy="54" rx="4.6" ry="5.6" fill="' + PAL_INK + '"/>';
        break;
      case 'cool':
        face = '<path d="M30 33H90" ' + k + '/><path d="M33 33H55Q55 46 44 46Q33 46 33 33Z" fill="' + PAL_INK + '"/><path d="M65 33H87Q87 46 76 46Q65 46 65 33Z" fill="' + PAL_INK + '"/>' +
          '<path d="M37 35.5h5l-4 5.5zM69 35.5h5l-4 5.5z" fill="#fff" opacity=".55"/>' + cheeks(51) + '<path d="M51 53Q61 59 71 51" ' + k + '/>';
        break;
      case 'wink':
        face = '<ellipse cx="43" cy="37" rx="6.5" ry="8" fill="' + PAL_INK + '"/><circle cx="45.2" cy="34" r="2.4" fill="#fff"/><path d="M71 39Q77 32 83 39" ' + k + '/>' + cheeks(47) +
          '<path d="M50 48Q60 56 70 47" ' + k + '/><path d="M61 52.5Q61 59 65.5 58.6Q69 58 68 51Z" fill="#ff6b81" stroke="' + PAL_INK + '" stroke-width="1.6" stroke-linejoin="round"/>';
        break;
      case 'sleepy':
        face = '<path d="M37 38Q43 43 49 38" ' + k + '/><path d="M71 38Q77 43 83 38" ' + k + '/>' + cheeks(47) + '<path d="M55 52Q60 55 65 52" ' + k + '/>';
        break;
      default:
        face = eyes(6.5, 8, 2.2, -3) + cheeks(47) + '<path d="M51 48Q60 56 69 48" ' + k + '/>';
    }
    return '<svg class="pal' + (cls ? ' ' + cls : '') + '" viewBox="-3 -3 126 88" aria-hidden="true">' +
      '<rect class="pal-sh" x="0" y="6" width="120" height="76" rx="15"/>' +
      '<rect x="0" y="0" width="120" height="76" rx="15" fill="#fbf6ea"/>' +
      '<rect x="4.5" y="4.5" width="111" height="67" rx="11" fill="none" stroke="' + PAL_INK + '" stroke-width="2.6"/>' +
      '<rect x="46" y="10" width="28" height="4.4" rx="2.2" fill="#f2455a"/>' +
      '<circle cx="14" cy="64" r="2.2" fill="#ddd3bd"/><circle cx="106" cy="64" r="2.2" fill="#ddd3bd"/>' + face + '</svg>';
  }
  // How the mascot feels about the current game.
  function palMood(n, ended) {
    if (n >= TOTAL) return 'cool';
    if (ended) return 'sleepy';
    if (n >= 50) return 'wow';
    if (n >= 25) return 'happy';
    if (n >= 10) return 'wink';
    return 'smile';
  }
  const badge = (abbr, cls, extra) => '<span class="plate-badge' + (cls ? ' ' + cls : '') + '" data-region="' + regionOf(abbr) + '"' + (extra || '') + '>' + abbr + '</span>';

  // Exact lookup table: compact form → set of abbreviations.
  const EXACT = new Map();
  function addExact(term, abbr) {
    const k = compact(norm(term));
    if (!k) return;
    if (!EXACT.has(k)) EXACT.set(k, new Set());
    EXACT.get(k).add(abbr);
  }
  PLATES.forEach((p) => {
    addExact(p.abbr, p.abbr);
    addExact(p.name, p.abbr);
    p.aliases.forEach((a) => addExact(a, p.abbr));
  });
  Object.entries(AMBIGUOUS_ALIASES).forEach(([k, list]) => list.forEach((a) => addExact(k, a)));

  // Fuzzy targets: full names, longer aliases and ambiguous aliases.
  const FUZZY_TARGETS = [];
  PLATES.forEach((p) => {
    FUZZY_TARGETS.push({ key: p.key, abbrs: [p.abbr] });
    p.aliases.forEach((a) => {
      const k = compact(norm(a));
      if (k.length >= 5) FUZZY_TARGETS.push({ key: k, abbrs: [p.abbr] });
    });
  });
  Object.entries(AMBIGUOUS_ALIASES).forEach(([k, list]) => {
    if (k.length >= 5) FUZZY_TARGETS.push({ key: k, abbrs: list.slice() });
  });

  /** Optimal string alignment distance (Levenshtein + adjacent transpositions). */
  function editDistance(a, b, max) {
    if (max == null) max = Infinity;
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null;
    let prev = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = new Array(b.length + 1);
      cur[0] = i;
      let rowMin = cur[0];
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          v = Math.min(v, prev2[j - 2] + 1);
        }
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev2 = prev;
      prev = cur;
    }
    return prev[b.length];
  }

  function fuzzyLimit(len) {
    if (len < 4) return 0;
    if (len <= 5) return 1;
    if (len <= 9) return 2;
    return 3;
  }

  function prefixMatches(qn) {
    const qc = compact(qn);
    if (!qc) return [];
    return SORTED_PLATES.filter((p) =>
      p.key.startsWith(qc) ||
      p.prefixTerms.some((t) => t.startsWith(qn) || compact(t).startsWith(qc)) ||
      (qn.length >= 2 && !qn.includes(' ') && p.words.some((w) => w.startsWith(qn))));
  }

  /** Best fuzzy matches on whole names. Returns {dist, abbrs} or null. */
  function fuzzyWhole(qc) {
    const max = fuzzyLimit(qc.length);
    if (!max) return null;
    let best = max + 1;
    let found = new Set();
    for (const t of FUZZY_TARGETS) {
      const d = editDistance(qc, t.key, max);
      if (d < best) { best = d; found = new Set(t.abbrs); } else if (d === best) t.abbrs.forEach((a) => found.add(a));
    }
    return best <= max ? { dist: best, abbrs: [...found].sort(byName) } : null;
  }

  /** Fuzzy match against the beginning of names, for partially typed words with a typo. */
  function fuzzyPrefix(qc) {
    if (qc.length < 4) return null;
    const max = qc.length <= 6 ? 1 : 2;
    let best = max + 1;
    let found = new Set();
    for (const t of FUZZY_TARGETS) {
      if (t.key.length <= qc.length) continue;
      let d = max + 1;
      for (const len of [qc.length - 1, qc.length, qc.length + 1]) {
        if (len > 0 && len <= t.key.length) d = Math.min(d, editDistance(qc, t.key.slice(0, len), max));
      }
      if (d < best) { best = d; found = new Set(t.abbrs); } else if (d === best) t.abbrs.forEach((a) => found.add(a));
    }
    return best <= max ? { dist: best, abbrs: [...found].sort(byName) } : null;
  }

  /**
   * Decide what the user meant when they press Enter.
   * Returns {kind:'empty'} | {kind:'match', abbr} | {kind:'ambiguous', abbrs} | {kind:'none'}.
   * 'ambiguous' with a single option means "Did you mean…?" (we never guess silently on short input).
   */
  function resolveInput(input) {
    const qn = norm(input);
    const qc = compact(qn);
    if (!qc) return { kind: 'empty' };

    const exact = EXACT.get(qc);
    if (exact) {
      const list = [...exact].sort(byName);
      return list.length === 1 ? { kind: 'match', abbr: list[0] } : { kind: 'ambiguous', abbrs: list };
    }

    const pre = prefixMatches(qn).map((p) => p.abbr);
    if (pre.length === 1 && qc.length >= 3) return { kind: 'match', abbr: pre[0] };
    if (pre.length >= 1) return { kind: 'ambiguous', abbrs: pre };

    for (const fz of [fuzzyWhole(qc), fuzzyPrefix(qc)]) {
      if (!fz) continue;
      return fz.abbrs.length === 1 ? { kind: 'match', abbr: fz.abbrs[0] } : { kind: 'ambiguous', abbrs: fz.abbrs };
    }
    return { kind: 'none' };
  }

  /**
   * Ranked list of plates for autocomplete and for filtering the list.
   * Lower score is better. Returns [{abbr, score}].
   */
  function searchPlates(input) {
    const qn = norm(input);
    const qc = compact(qn);
    if (!qc) return [];
    const scores = new Map();
    const give = (abbr, s) => { if (!scores.has(abbr) || scores.get(abbr) > s) scores.set(abbr, s); };

    const exact = EXACT.get(qc);
    if (exact) exact.forEach((a) => give(a, 0));
    for (const p of PLATES) {
      if (p.key.startsWith(qc) || p.norm.startsWith(qn)) give(p.abbr, 1);
      else if (qc.length <= 2 && p.abbr.toLowerCase().startsWith(qc)) give(p.abbr, 1.5);
      else if (p.prefixTerms.some((t) => t.startsWith(qn)) ||
        (qn.length >= 2 && p.words.some((w) => w.startsWith(qn)))) give(p.abbr, 2);
      else if (qc.length >= 3 && p.key.includes(qc)) give(p.abbr, 3);
    }
    if (qc.length >= 4) {
      const whole = fuzzyWhole(qc);
      if (whole) whole.abbrs.forEach((a) => give(a, 4 + whole.dist));
      const part = fuzzyPrefix(qc);
      if (part) part.abbrs.forEach((a) => give(a, 6 + part.dist));
    }
    return [...scores.entries()]
      .map(([abbr, score]) => ({ abbr, score }))
      .sort((a, b) => a.score - b.score || byName(a.abbr, b.abbr));
  }

  /* ---------- Game state ---------- */

  const isTs = (v) => typeof v === 'number' && isFinite(v) && v > 0 && v < 8.64e15;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const MAX_TRACK = 20000;
  const MAX_FILLS = 400;

  function newId(now) {
    return Math.floor(now || Date.now()).toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function emptyGame() {
    return { id: '', name: '', createdAt: null, startedAt: null, endedAt: null, found: {}, locs: {}, notes: {}, info: {}, past: {}, from: null, to: null, rmt: null, track: [], fills: {}, sync: null, mt: {}, nmt: null, emt: null };
  }

  function defaultState() {
    return {
      schema: SCHEMA_VERSION,
      game: emptyGame(),
      games: [],
      settings: { appearance: 'system', foundSort: 'alpha', location: true, track: true, units: 'mi', roadFill: true, keepAwake: false },
      ui: { foundCollapsed: false, locAsked: false, locGranted: false, awakeTold: false, nameAsked: false, view: 'todo' },
      restore: null,
    };
  }

  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

  /** A clean location object, or null. */
  function sanitizeLoc(l) {
    if (!l || typeof l !== 'object' || !isNum(l.lat) || !isNum(l.lon)) return null;
    if (Math.abs(l.lat) > 90 || Math.abs(l.lon) > 180) return null;
    const out = { lat: round(l.lat, 5), lon: round(l.lon, 5) };
    if (isNum(l.acc) && l.acc >= 0) out.acc = Math.round(l.acc);
    if (isNum(l.alt)) out.alt = Math.round(l.alt);
    if (isNum(l.spd) && l.spd >= 0) out.spd = round(l.spd, 1);
    if (isNum(l.hd) && l.hd >= 0 && l.hd <= 360) out.hd = Math.round(l.hd);
    if (l.approx) out.approx = true;
    if (l.moved) out.moved = true;
    return out;
  }

  /** A find's record: everything known about the moment it was found. Any simple field is kept,
   *  so fields added by later versions survive older code and backups. */
  function sanitizeInfo(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(o)) {
      if (n >= 60 || !/^[a-zA-Z][a-zA-Z0-9]{0,15}$/.test(k)) continue;
      if (isNum(v) || typeof v === 'boolean') out[k] = v;
      else if (typeof v === 'string') out[k] = v.slice(0, 120);
      else if (v === null) out[k] = null;
      else continue;
      n++;
    }
    return n ? out : null;
  }
  const MAX_PAST = 5;
  /** Earlier sightings of a plate that were later removed, kept so nothing is lost. */
  function sanitizePast(list) {
    if (!Array.isArray(list)) return null;
    const out = [];
    list.forEach((x) => {
      if (!x || typeof x !== 'object' || !isTs(x.ts)) return;
      const r = { ts: x.ts };
      if (isTs(x.gone)) r.gone = x.gone;
      const l = sanitizeLoc(x.loc); if (l) r.loc = l;
      if (x.note && typeof x.note === 'object') {
        const by = typeof x.note.by === 'string' ? x.note.by.trim().slice(0, 30) : '', text = typeof x.note.text === 'string' ? x.note.text.trim().slice(0, 300) : '';
        if (by || text) r.note = Object.assign(by ? { by } : {}, text ? { text } : {});
      }
      const i = sanitizeInfo(x.info); if (i) r.info = i;
      out.push(r);
    });
    return out.length ? out.slice(-MAX_PAST) : null;
  }

  /** The trip's starting point or destination: { lat, lon, name }. */
  function sanitizePlace(o) {
    const l = o && sanitizeLoc(o);
    if (!l) return null;
    const out = { lat: l.lat, lon: l.lon };
    if (typeof o.name === 'string' && o.name.trim()) out.name = o.name.trim().slice(0, 60);
    return out;
  }

  /** Accepts anything; returns a valid game object, dropping what doesn't make sense. */
  function sanitizeGame(g) {
    const out = emptyGame();
    if (!g || typeof g !== 'object') return out;
    if (typeof g.id === 'string' && /^[a-z0-9]{4,24}$/i.test(g.id)) out.id = g.id;
    if (typeof g.name === 'string') out.name = g.name.trim().slice(0, 60);
    if (isTs(g.createdAt)) out.createdAt = g.createdAt;
    if (isTs(g.startedAt)) out.startedAt = g.startedAt;
    if (isTs(g.endedAt)) out.endedAt = g.endedAt;
    if (Array.isArray(g.found)) {
      const now = Date.now();
      g.found.forEach((a) => { const k = String(a).toUpperCase(); if (PLATE_BY_ABBR[k]) out.found[k] = now; });
    } else if (g.found && typeof g.found === 'object') {
      for (const [k, v] of Object.entries(g.found)) {
        const a = String(k).toUpperCase();
        if (PLATE_BY_ABBR[a] && isTs(v)) out.found[a] = v;
      }
    }
    if (g.locs && typeof g.locs === 'object') {
      for (const [a, l] of Object.entries(g.locs)) {
        const c = out.found[a] && sanitizeLoc(l);
        if (c) out.locs[a] = c;
      }
    }
    if (g.notes && typeof g.notes === 'object') {
      for (const [a, n] of Object.entries(g.notes)) {
        if (!out.found[a] || !n || typeof n !== 'object') continue;
        const by = typeof n.by === 'string' ? n.by.trim().slice(0, 30) : '';
        const text = typeof n.text === 'string' ? n.text.trim().slice(0, 300) : '';
        if (by || text) out.notes[a] = Object.assign(by ? { by } : {}, text ? { text } : {});
      }
    }
    if (g.info && typeof g.info === 'object') {
      for (const [a, o] of Object.entries(g.info)) { const c = out.found[a] && sanitizeInfo(o); if (c) out.info[a] = c; }
    }
    if (g.past && typeof g.past === 'object') {
      for (const [a, list] of Object.entries(g.past)) { const c = PLATE_BY_ABBR[a] && sanitizePast(list); if (c) out.past[a] = c; }
    }
    out.from = sanitizePlace(g.from);
    out.to = sanitizePlace(g.to);
    if (isTs(g.rmt)) out.rmt = g.rmt;
    if (Array.isArray(g.track)) {
      out.track = g.track.filter((p) => Array.isArray(p) && isTs(p[0]) && isNum(p[1]) && isNum(p[2]) &&
        Math.abs(p[1]) <= 90 && Math.abs(p[2]) <= 180).map((p) => [p[0], round(p[1], 4), round(p[2], 4)]);
      out.track.sort((a, b) => a[0] - b[0]);
      if (out.track.length > MAX_TRACK) out.track = out.track.slice(-MAX_TRACK);
    }
    if (g.fills && typeof g.fills === 'object') {
      let n = 0;
      for (const [k, f] of Object.entries(g.fills)) {
        if (n >= MAX_FILLS || !FILL_KEY_RE.test(k) || !f || typeof f !== 'object') continue;
        if (Array.isArray(f.p) && f.p.length >= 4 && f.p.length <= 8000 && f.p.length % 2 === 0 && f.p.every(isNum) && isNum(f.km) && f.km >= 0) {
          out.fills[k] = { p: f.p.map((v) => round(v, 5)), km: round(f.km, 2), s: isNum(f.s) && f.s > 0 ? Math.round(f.s) : 0 };
          n++;
        } else if (isTs(f.fail)) {
          out.fills[k] = { fail: f.fail, bad: !!f.bad };
          n++;
        }
      }
    }
    if (out.endedAt && out.startedAt && out.endedAt < out.startedAt) out.endedAt = null;
    // Live trips: the shared channel, and when each plate, the name and the finish were last changed.
    if (g.sync && typeof g.sync === 'object' && LIVE_TOPIC_RE.test(g.sync.topic) && LIVE_KEY_RE.test(g.sync.key)) {
      out.sync = { topic: g.sync.topic, key: g.sync.key };
    }
    if (g.mt && typeof g.mt === 'object') {
      for (const [k, v] of Object.entries(g.mt)) { const a = String(k).toUpperCase(); if (PLATE_BY_ABBR[a] && isTs(v)) out.mt[a] = v; }
    }
    if (isTs(g.nmt)) out.nmt = g.nmt;
    if (isTs(g.emt)) out.emt = g.emt;
    return out;
  }

  function sanitizeState(s) {
    const d = defaultState();
    if (!s || typeof s !== 'object') { d.game.id = newId(); return d; }
    d.game = sanitizeGame(s.game);
    if (Array.isArray(s.games)) d.games = s.games.slice(0, 500).map(sanitizeGame);
    // Every game needs a unique id (older data has none).
    const seen = new Set();
    [d.game].concat(d.games).forEach((g) => {
      if (!g.id || seen.has(g.id)) g.id = newId(g.createdAt || g.startedAt || Date.now());
      seen.add(g.id);
      if (!g.createdAt) g.createdAt = g.startedAt || null;
    });
    const st = s.settings || {};
    if (['system', 'light', 'dark'].includes(st.appearance)) d.settings.appearance = st.appearance;
    if (['alpha', 'recent'].includes(st.foundSort)) d.settings.foundSort = st.foundSort;
    if (typeof st.location === 'boolean') d.settings.location = st.location;
    if (typeof st.track === 'boolean') d.settings.track = st.track;
    if (['mi', 'km'].includes(st.units)) d.settings.units = st.units;
    if (typeof st.roadFill === 'boolean') d.settings.roadFill = st.roadFill;
    if (typeof st.keepAwake === 'boolean') d.settings.keepAwake = st.keepAwake;
    if (typeof st.liveName === 'string') d.settings.liveName = st.liveName.trim().slice(0, 30);
    const ui = s.ui || {};
    d.ui.foundCollapsed = !!ui.foundCollapsed;
    d.ui.locAsked = !!ui.locAsked;
    d.ui.locGranted = !!ui.locGranted;
    d.ui.awakeTold = !!ui.awakeTold;
    d.ui.nameAsked = !!ui.nameAsked;
    if (['todo', 'found', 'all'].includes(ui.view)) d.ui.view = ui.view;
    if (s.restore && typeof s.restore === 'object' && s.restore.game) {
      d.restore = { game: sanitizeGame(s.restore.game), savedAt: isTs(s.restore.savedAt) ? s.restore.savedAt : Date.now() };
    }
    return d;
  }

  // Each entry upgrades data from schema N to N+1. Add new ones here; never edit old ones.
  const MIGRATIONS = {
    // 0 = unversioned data (e.g. a bare game object).
    0: (s) => ({
      schema: 1,
      game: s.game || { name: s.name, startedAt: s.startedAt, found: s.found },
      settings: s.settings, ui: s.ui, restore: s.restore,
    }),
    // 1 → 2: one game becomes the first of many; finds can carry a location.
    1: (s) => Object.assign({}, s, { schema: 2, games: [] }),
  };

  function migrateState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Saved data is not an object');
    let s = raw;
    let v = Number.isInteger(s.schema) && s.schema >= 0 ? s.schema : 0;
    if (v > SCHEMA_VERSION) v = SCHEMA_VERSION; // newer data: keep what we understand
    while (v < SCHEMA_VERSION) {
      const step = MIGRATIONS[v];
      if (!step) throw new Error('No migration from schema ' + v);
      s = step(s);
      v = s.schema;
    }
    return sanitizeState(s);
  }

  /** Never throws. status: 'new' | 'ok' | 'recovered' | 'unavailable'. */
  function loadState(storage) {
    let raw = null;
    const fresh = () => { const d = defaultState(); d.game.id = newId(); return d; };
    try {
      if (!storage) return { state: fresh(), status: 'unavailable' };
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      return { state: fresh(), status: 'unavailable' };
    }
    if (raw == null) return { state: fresh(), status: 'new' };
    try {
      return { state: migrateState(JSON.parse(raw)), status: 'ok' };
    } catch (e) {
      // Keep the unreadable data aside instead of destroying it.
      try { storage.setItem(STORAGE_KEY + '.corrupt', String(raw)); } catch (_) { /* ignore */ }
      return { state: fresh(), status: 'recovered' };
    }
  }

  function saveState(storage, state) {
    try {
      if (!storage) return false;
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  const foundCount = (game) => Object.keys(game.found).length;

  /** Pure state transitions used by the UI (and the tests). */
  function markFound(state, abbr, now, loc) {
    if (!PLATE_BY_ABBR[abbr] || state.game.found[abbr]) return state;
    const next = clone(state);
    next.game.found[abbr] = now;
    const l = sanitizeLoc(loc);
    if (l) next.game.locs[abbr] = l;
    if (!next.game.startedAt) next.game.startedAt = now;
    if (!next.game.createdAt) next.game.createdAt = now;
    next.game.endedAt = null; // finding a plate re-opens a finished trip
    next.restore = null; // "restore last game" is only offered until a new plate is found
    return next;
  }

  function markNotFound(state, abbr) {
    if (!state.game.found[abbr]) return state;
    const next = clone(state);
    archiveFind(next.game, abbr, Date.now());
    delete next.game.found[abbr];
    delete next.game.locs[abbr];
    delete next.game.notes[abbr];
    delete next.game.info[abbr];
    return next;
  }

  /** When the recorded route passed a spot: { t, km (how far the spot is from the route), est }, or null
   *  if the route never came within 2 km. Where the route passes the same spot twice, the pass nearest
   *  in time to `near` wins. The plate's own pin is left out, so a wrong GPS fix can't pull the answer. */
  const ROUTE_SNAP_KM = 2;
  function timeAtSpot(game, abbr, lat, lon, near) {
    const g = Object.assign({}, game, { locs: Object.assign({}, game.locs) });
    delete g.locs[abbr];
    const pts = routePoints(g);
    if (!pts.length) return null;
    const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
    const xy = (p) => [(p.lon - lon) * kx, (p.lat - lat) * ky];
    const cands = [];
    const add = (t, d, est) => cands.push({ t: Math.round(t), km: d, est: !!est });
    if (pts.length === 1) { const [x, y] = xy(pts[0]); add(pts[0].t, Math.hypot(x, y), pts[0].est); }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const [ax, ay] = xy(a), [bx, by] = xy(b);
      const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      const segKm = Math.sqrt(len2), h = (b.t - a.t) / 36e5;
      if (h > 0 && segKm / h > 250 && segKm > 5) continue; // a jump, not a drive
      const f = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      add(a.t + f * (b.t - a.t), Math.hypot(ax + f * dx, ay + f * dy), a.est || b.est);
    }
    const best = Math.min(...cands.map((c) => c.km));
    if (!(best <= ROUTE_SNAP_KM)) return null;
    const close = cands.filter((c) => c.km <= best + 0.3);
    close.sort((x, y) => Math.abs(x.t - near) - Math.abs(y.t - near) || x.km - y.km);
    return close[0];
  }

  /** Works out every plate's number, day, previous plate and distance so far again, from the times as they are now. */
  const ORDER_KEYS = ['n', 'day', 'of', 'prev', 'gapS', 'local', 'wd', 'kmSoFar', 'sinceStartS'];
  function renumberFinds(game) {
    for (const a of Object.keys(game.info)) {
      const i = Object.assign({}, game.info[a]);
      ORDER_KEYS.forEach((k) => delete i[k]);
      game.info[a] = i;
    }
    fillFindInfo(game);
  }

  /** Puts a find's pin where the person says it belongs. The phone's own GPS spot is kept in the record.
   *  The find's time moves to when the route passed the new spot, and every plate's order follows. */
  function movePin(game, abbr, lat, lon, now) {
    const l = sanitizeLoc({ lat, lon, moved: true });
    if (!l || !game.found[abbr]) return false;
    const old = game.locs[abbr];
    const i = Object.assign({}, game.info[abbr]);
    const when = timeAtSpot(game, abbr, l.lat, l.lon, game.found[abbr]);
    if (when && when.t !== game.found[abbr]) {
      if (!('origAt' in i)) i.origAt = game.found[abbr];
      game.found[abbr] = when.t;
      i.timeFrom = when.est ? 'route-estimated' : 'route';
      i.routeKm = round(when.km, 2);
      if (game.startedAt && when.t < game.startedAt) game.startedAt = when.t;
    } else if (!when) {
      i.timeFrom = 'kept';
    }
    if (old && !old.moved && !('gpsLat' in i)) {
      i.gpsLat = old.lat; i.gpsLon = old.lon;
      if (isNum(old.acc)) i.gpsAcc = old.acc;
    }
    if (!old && !('gpsLat' in i)) i.gpsLat = null; // there was no GPS spot
    i.pinMoves = (i.pinMoves || 0) + 1;
    i.pinMovedAt = now;
    // Where you were gets worked out again for the new spot.
    ['geo', 'inState', 'inHome', 'homeKm', 'town', 'townState', 'townKm'].forEach((k) => delete i[k]);
    game.info[abbr] = i;
    game.locs[abbr] = l;
    renumberFinds(game);
    return true;
  }
  /** Puts a moved pin back on the phone's original GPS spot. */
  function resetPin(game, abbr) {
    const i = game.info[abbr];
    if (!game.found[abbr] || !i || !isNum(i.gpsLat) || !isNum(i.gpsLon)) return false;
    const l = sanitizeLoc({ lat: i.gpsLat, lon: i.gpsLon, acc: i.gpsAcc });
    if (!l) return false;
    game.locs[abbr] = l;
    const n = Object.assign({}, i);
    if (isTs(i.origAt)) game.found[abbr] = i.origAt;
    ['gpsLat', 'gpsLon', 'gpsAcc', 'origAt', 'timeFrom', 'routeKm', 'geo', 'inState', 'inHome', 'homeKm', 'town', 'townState', 'townKm'].forEach((k) => delete n[k]);
    n.pinResetAt = Date.now();
    game.info[abbr] = n;
    renumberFinds(game);
    return true;
  }

  /** Keeps a removed sighting (when, where, who, its record) in the plate's history. */
  function archiveFind(g, abbr, now) {
    if (!g.found[abbr]) return;
    const r = { ts: g.found[abbr], gone: now };
    if (g.locs[abbr]) r.loc = g.locs[abbr];
    if (g.notes[abbr]) r.note = g.notes[abbr];
    if (g.info[abbr]) r.info = g.info[abbr];
    g.past[abbr] = (g.past[abbr] || []).concat(r).slice(-MAX_PAST);
  }

  /** Attaches a location to a find, only if that exact find still exists. */
  function setFindLocation(state, abbr, ts, loc) {
    const l = sanitizeLoc(loc);
    if (!l || state.game.found[abbr] !== ts) return state;
    const next = clone(state);
    next.game.locs[abbr] = l;
    return next;
  }

  function applyReset(state, now) {
    const next = clone(state);
    if (foundCount(state.game) > 0) next.restore = { game: clone(state.game), savedAt: now };
    next.game = Object.assign(emptyGame(), { id: state.game.id, name: state.game.name, createdAt: now });
    // A reset is for this phone only: it leaves the live trip so other phones keep their progress.
    return next;
  }

  function applyRestore(state) {
    if (!state.restore) return state;
    const next = clone(state);
    next.game = sanitizeGame(state.restore.game);
    if (!next.game.id) next.game.id = state.game.id;
    next.restore = null;
    return next;
  }

  /** Combine two games: union of plates, keeping the earliest timestamp (and its location) for each. */
  function mergeGames(a, b) {
    const out = sanitizeGame(a);
    const other = sanitizeGame(b);
    for (const [abbr, ts] of Object.entries(other.found)) {
      if (!out.found[abbr] || ts < out.found[abbr]) {
        out.found[abbr] = ts;
        // The location belongs to whichever find is kept.
        if (other.locs[abbr]) out.locs[abbr] = other.locs[abbr]; else delete out.locs[abbr];
      } else if (ts === out.found[abbr] && !out.locs[abbr] && other.locs[abbr]) {
        out.locs[abbr] = other.locs[abbr];
      }
      if (other.notes[abbr]) out.notes[abbr] = Object.assign({}, other.notes[abbr], out.notes[abbr] || {});
    }
    if (!out.name && other.name) out.name = other.name;
    const starts = [out.startedAt, other.startedAt].filter(isTs);
    out.startedAt = starts.length ? Math.min(...starts) : null;
    const created = [out.createdAt, other.createdAt].filter(isTs);
    out.createdAt = created.length ? Math.min(...created) : null;
    if (other.track.length) {
      const seen = new Set(out.track.map((p) => p[0]));
      out.track = out.track.concat(other.track.filter((p) => !seen.has(p[0]))).sort((x, y) => x[0] - y[0]);
      if (out.track.length > MAX_TRACK) out.track = out.track.slice(-MAX_TRACK);
    }
    // Keep filled-in roads from both (a gap that no longer exists is simply never used).
    out.fills = Object.assign({}, other.fills || {}, out.fills || {});
    for (const [a, t] of Object.entries(other.mt)) if (!out.mt[a] || t > out.mt[a]) out.mt[a] = t;
    if (!out.sync && other.sync) out.sync = other.sync;
    return out;
  }

  /** mode: 'replace' | 'merge' | 'new' (keep the current game in My Games and play the incoming one). */
  function applyImport(state, incoming, mode, now) {
    const next = clone(state);
    if (mode === 'merge') {
      next.game = mergeGames(state.game, incoming);
      next.game.id = state.game.id;
      if (incoming.sync) next.game.sync = clone(incoming.sync);
    } else if (mode === 'new') {
      if (hasProgress(state.game)) next.games.unshift(clone(state.game));
      next.game = sanitizeGame(incoming);
      next.game.id = newId(now);
      next.game.createdAt = next.game.createdAt || now;
      next.restore = null;
    } else {
      if (foundCount(state.game) > 0) next.restore = { game: clone(state.game), savedAt: now };
      next.game = sanitizeGame(incoming);
      next.game.id = state.game.id;
      // A replaced game only stays live if the incoming one is live.
      next.game.sync = incoming.sync ? clone(incoming.sync) : null;
    }
    return next;
  }

  /* ---------- Several games (My Games) ---------- */

  const hasProgress = (g) => foundCount(g) > 0 || !!g.name || g.track.length > 0;
  const lastActivity = (g) => Math.max(g.endedAt || 0, ...Object.values(g.found), g.createdAt || 0, g.startedAt || 0);

  /** Every game, current first, then most recently played. */
  function allGames(state) {
    return [state.game].concat(state.games.slice().sort((a, b) => lastActivity(b) - lastActivity(a)));
  }
  const gameById = (state, id) => allGames(state).find((g) => g.id === id) || null;

  /** Starts a new game; the current one is kept in My Games (unless it is still empty). */
  function newGame(state, name, now) {
    const next = clone(state);
    if (hasProgress(state.game)) next.games.unshift(clone(state.game));
    next.game = Object.assign(emptyGame(), { id: newId(now), name: String(name || '').trim().slice(0, 60), createdAt: now });
    next.restore = null;
    return next;
  }

  function switchGame(state, id) {
    if (state.game.id === id) return state;
    const idx = state.games.findIndex((g) => g.id === id);
    if (idx < 0) return state;
    const next = clone(state);
    const [g] = next.games.splice(idx, 1);
    if (hasProgress(state.game)) next.games.unshift(next.game);
    next.game = g;
    next.restore = null;
    return next;
  }

  function deleteGame(state, id, now) {
    const next = clone(state);
    if (state.game.id === id) {
      const rest = allGames(state).slice(1);
      if (rest.length) {
        next.game = clone(rest[0]);
        next.games = next.games.filter((g) => g.id !== rest[0].id);
      } else {
        next.game = Object.assign(emptyGame(), { id: newId(now), createdAt: now });
      }
      next.restore = null;
    } else {
      next.games = next.games.filter((g) => g.id !== id);
    }
    return next;
  }

  function updateGame(state, id, fn) {
    const next = clone(state);
    const g = next.game.id === id ? next.game : next.games.find((x) => x.id === id);
    if (g) fn(g);
    return next;
  }
  const renameGame = (state, id, name) => updateGame(state, id, (g) => { g.name = String(name || '').trim().slice(0, 60); });
  const finishGame = (state, id, now) => updateGame(state, id, (g) => { g.endedAt = now; });
  const resumeGame = (state, id) => updateGame(state, id, (g) => { g.endedAt = null; });

  /** Adds games from a backup: same id → merged, new id → added to My Games. */
  function addGames(state, games) {
    let next = clone(state);
    let added = 0, merged = 0;
    for (const raw of games) {
      const g = sanitizeGame(raw);
      if (!foundCount(g) && !g.name && !g.track.length) continue;
      if (g.id && next.game.id === g.id) { next.game = Object.assign(mergeGames(next.game, g), { id: g.id }); merged++; continue; }
      const i = g.id ? next.games.findIndex((x) => x.id === g.id) : -1;
      if (i >= 0) { next.games[i] = Object.assign(mergeGames(next.games[i], g), { id: g.id }); merged++; continue; }
      if (!g.id || next.game.id === g.id) g.id = newId();
      g.createdAt = g.createdAt || g.startedAt || Date.now();
      next.games.push(g);
      added++;
    }
    return { state: next, added, merged };
  }

  /** Adds a GPS point to the current game's route if it's far enough from the last one. */
  function addTrackPoint(state, t, lat, lon) {
    const tr = state.game.track;
    const last = tr[tr.length - 1];
    if (last) {
      const km = distanceKm(last[2], last[1], lon, lat);
      if (km < 0.4 && t - last[0] < 600000) return false;
      if (km < 0.05) return false;
    }
    tr.push([t, round(lat, 4), round(lon, 4)]);
    if (tr.length > MAX_TRACK) state.game.track = tr.filter((p, i) => i % 2 === 0 || i > tr.length - 500);
    return true;
  }

  function distanceKm(lon1, lat1, lon2, lat2) {
    const R = Math.PI / 180;
    const a = Math.sin(((lat2 - lat1) * R) / 2) ** 2 +
      Math.cos(lat1 * R) * Math.cos(lat2 * R) * Math.sin(((lon2 - lon1) * R) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  /* ---------- Share link codec ----------
   * Binary layout (then base64url):
   *   u8      format version (1)
   *   7 bytes bitmask of found plates (bit i = PLATE_DATA[i])
   *   varint  base time, minutes since epoch (earliest found)
   *   varint  zigzag(base - startedAt) in minutes, startedAt=0 → none
   *   varint  per found plate (in index order): minutes after base
   *   varint  name length, then UTF-8 name bytes
   */
  const LINK_FORMAT = 1;
  const MASK_BYTES = Math.ceil(TOTAL / 8);

  function pushVarint(out, n) {
    n = Math.max(0, Math.floor(n));
    while (n >= 128) { out.push((n % 128) | 128); n = Math.floor(n / 128); }
    out.push(n);
  }
  function readVarint(bytes, pos) {
    let n = 0, mul = 1, b;
    do {
      if (pos.i >= bytes.length) throw new Error('Truncated link');
      b = bytes[pos.i++];
      n += (b & 127) * mul;
      mul *= 128;
      if (mul > 2 ** 56) throw new Error('Bad number in link');
    } while (b & 128);
    return n;
  }
  const zig = (n) => (n >= 0 ? n * 2 : -n * 2 - 1);
  const unzig = (n) => (n % 2 === 0 ? n / 2 : -(n + 1) / 2);

  function b64urlEncode(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(str) {
    if (!/^[A-Za-z0-9_-]*$/.test(str)) throw new Error('Invalid characters in link');
    let s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // Format 2 adds where each plate was found, rounded to 0.01° (about 1 km).
  // Links without locations stay format 1 so older copies of the app can still read them.
  const LINK_FORMAT_LOC = 2;
  const LIVE_TOPIC_RE = /^lpg-[A-Za-z0-9_-]{16,40}$/;
  const LIVE_KEY_RE = /^[A-Za-z0-9_-]{22}$/;

  function encodeGame(game) {
    const g = sanitizeGame(game);
    const idx = [];
    PLATES.forEach((p, i) => { if (g.found[p.abbr]) idx.push(i); });
    const withLoc = idx.filter((i) => g.locs[PLATES[i].abbr]);
    const bytes = [withLoc.length ? LINK_FORMAT_LOC : LINK_FORMAT];
    const mask = new Array(MASK_BYTES).fill(0);
    idx.forEach((i) => { mask[i >> 3] |= 1 << (i & 7); });
    bytes.push(...mask);
    const mins = idx.map((i) => Math.floor(g.found[PLATES[i].abbr] / 60000));
    const base = mins.length ? Math.min(...mins) : (g.startedAt ? Math.floor(g.startedAt / 60000) : 0);
    pushVarint(bytes, base);
    pushVarint(bytes, g.startedAt ? zig(base - Math.floor(g.startedAt / 60000)) + 1 : 0);
    mins.forEach((m) => pushVarint(bytes, m - base));
    const nameBytes = new TextEncoder().encode(g.name);
    pushVarint(bytes, nameBytes.length);
    bytes.push(...nameBytes);
    if (withLoc.length) {
      const bits = new Array(Math.ceil(idx.length / 8)).fill(0);
      idx.forEach((i, k) => { if (g.locs[PLATES[i].abbr]) bits[k >> 3] |= 1 << (k & 7); });
      bytes.push(...bits);
      let plat = 0, plon = 0;
      withLoc.forEach((i) => {
        const l = g.locs[PLATES[i].abbr];
        const la = Math.round(l.lat * 100), lo = Math.round(l.lon * 100);
        pushVarint(bytes, zig(la - plat));
        pushVarint(bytes, zig(lo - plon));
        plat = la; plon = lo;
      });
    }
    return b64urlEncode(Uint8Array.from(bytes));
  }

  function decodeGame(code) {
    const bytes = b64urlDecode(String(code || ''));
    if (bytes.length < 1 + MASK_BYTES) throw new Error('Link is too short');
    const fmt = bytes[0];
    if (fmt !== LINK_FORMAT && fmt !== LINK_FORMAT_LOC) throw new Error('Unsupported link version');
    const pos = { i: 1 + MASK_BYTES };
    const idx = [];
    for (let i = 0; i < TOTAL; i++) if (bytes[1 + (i >> 3)] & (1 << (i & 7))) idx.push(i);
    const base = readVarint(bytes, pos);
    const startCode = readVarint(bytes, pos);
    const game = emptyGame();
    for (const i of idx) game.found[PLATES[i].abbr] = (base + readVarint(bytes, pos)) * 60000;
    if (startCode > 0) game.startedAt = (base - unzig(startCode - 1)) * 60000;
    const len = readVarint(bytes, pos);
    if (pos.i + len > bytes.length) throw new Error('Truncated name');
    game.name = new TextDecoder().decode(bytes.slice(pos.i, pos.i + len));
    pos.i += len;
    if (fmt === LINK_FORMAT_LOC) {
      const nb = Math.ceil(idx.length / 8);
      if (pos.i + nb > bytes.length) throw new Error('Truncated locations');
      const bits = bytes.slice(pos.i, pos.i + nb);
      pos.i += nb;
      let plat = 0, plon = 0;
      idx.forEach((i, k) => {
        if (!(bits[k >> 3] & (1 << (k & 7)))) return;
        plat += unzig(readVarint(bytes, pos));
        plon += unzig(readVarint(bytes, pos));
        game.locs[PLATES[i].abbr] = { lat: plat / 100, lon: plon / 100, approx: true };
      });
    }
    const clean = sanitizeGame(game);
    if (foundCount(clean) !== idx.length) throw new Error('Link has invalid dates');
    return clean;
  }

  /** Finds "game=…" in a URL, a hash, or any pasted text. Returns the game or null.
   *  A live trip's link also carries "live=<channel>.<key>", which joins the game to that channel. */
  function parseGameLink(text) {
    const str = String(text || '');
    const m = /(?:^|[#&?\s])game=([A-Za-z0-9_-]+)/.exec(str);
    if (!m) return null;
    let g;
    try { g = decodeGame(m[1]); } catch (e) { return null; }
    const lv = parseLiveParam(str);
    if (lv) g.sync = lv;
    return g;
  }
  function parseLiveParam(text) {
    const m = /(?:^|[#&?\s])live=(lpg-[A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/.exec(String(text || ''));
    return m && LIVE_TOPIC_RE.test(m[1]) && LIVE_KEY_RE.test(m[2]) ? { topic: m[1], key: m[2] } : null;
  }
  const liveParam = (sync) => (sync ? '&live=' + sync.topic + '.' + sync.key : '');

  /* ---------- Live trips: the pure part (message format and merging) ----------
   * Every phone keeps the whole trip. A message is a snapshot of the trip with, for each
   * plate, when it was last changed (found, moved back, or its note edited). Merging keeps
   * the newest change per plate, so every phone ends up with the same trip whatever order
   * messages arrive in. A plate found on two phones keeps the earliest sighting. */
  function liveBody(g, a) {
    if (!g.found[a]) return '';
    const l = g.locs[a], n = g.notes[a] || {};
    const b = [g.found[a], l ? round(l.lat, 5) : null, l ? round(l.lon, 5) : null, n.by || '', n.text || ''];
    if (l && l.moved) b.push(1);
    return JSON.stringify(b);
  }
  const liveMt = (g, a) => g.mt[a] || g.found[a] || 0;
  /** Stamps plates (and the name and finish) whose content differs from `known` (a map from liveBodies). */
  function stampLiveChanges(g, known, now) {
    let changed = false;
    for (const p of PLATES) {
      if (liveBody(g, p.abbr) !== (known.p[p.abbr] || '')) { g.mt[p.abbr] = Math.max(now, liveMt(g, p.abbr) + 1); changed = true; }
    }
    if ((g.name || '') !== known.n) { g.nmt = now; changed = true; }
    if ((g.endedAt || null) !== known.e) { g.emt = now; changed = true; }
    if (routeEnds(g) !== (known.r || '')) { g.rmt = now; changed = true; }
    return changed;
  }
  function liveBodies(g) {
    const p = {};
    PLATES.forEach((x) => { const b = liveBody(g, x.abbr); if (b) p[x.abbr] = b; });
    return { p, n: g.name || '', e: g.endedAt || null, r: routeEnds(g) };
  }
  /** The trip's start and destination as one comparable string. */
  const routeEnds = (g) => (g.from || g.to ? JSON.stringify([g.from || null, g.to || null]) : '');
  function buildLiveMsg(g, dev, who, now) {
    const p = {};
    PLATES.forEach(({ abbr: a }) => {
      const mt = liveMt(g, a);
      if (!mt) return;
      if (!g.found[a]) { p[a] = [0, mt]; return; }
      const l = g.locs[a], n = g.notes[a] || {};
      const r = [g.found[a], mt, l ? round(l.lat, 5) : null, l ? round(l.lon, 5) : null, n.by || '', n.text || '', l && l.moved ? 1 : ''];
      while (r.length > 2 && (r[r.length - 1] === '' || r[r.length - 1] === null)) r.pop();
      p[a] = r;
    });
    const m = { v: 1, d: dev, w: who || '', t: now, n: g.name || '', nm: g.nmt || 0, e: g.endedAt || 0, em: g.emt || 0, s: g.startedAt || 0, p };
    if (g.from || g.to || g.rmt) { m.r = routeEnds(g); m.rm = g.rmt || 0; }
    return m;
  }
  /** Merges a received message into a game. Returns { game, changes, behind }:
   *  changes lists plates this phone takes from the message; behind means the sender lacks something we have. */
  function mergeLive(game, m) {
    const g = sanitizeGame(game);
    const changes = [];
    let behind = false, retimed = false;
    if (!m || m.v !== 1 || !m.p || typeof m.p !== 'object') return { game: g, changes, behind: false };
    const setFrom = (a, r) => {
      if (!r[0]) { archiveFind(g, a, Date.now()); delete g.found[a]; delete g.locs[a]; delete g.notes[a]; delete g.info[a]; return; }
      if (g.found[a] && g.found[a] !== r[0]) {
        if (r[6] === 1) retimed = true; // the same sighting, its pin (and so its time) moved by hand
        else { archiveFind(g, a, Date.now()); delete g.info[a]; } // a different sighting replaces ours
      }
      g.found[a] = r[0];
      const l = isNum(r[2]) && isNum(r[3]) ? sanitizeLoc({ lat: r[2], lon: r[3], moved: r[6] === 1 }) : null;
      if (l) g.locs[a] = l; else delete g.locs[a];
      const by = typeof r[4] === 'string' ? r[4].trim().slice(0, 30) : '', text = typeof r[5] === 'string' ? r[5].trim().slice(0, 300) : '';
      if (by || text) g.notes[a] = Object.assign(by ? { by } : {}, text ? { text } : {}); else delete g.notes[a];
    };
    const remoteBody = (r) => {
      if (!r[0]) return '';
      const b = [r[0], isNum(r[2]) ? round(r[2], 5) : null, isNum(r[3]) ? round(r[3], 5) : null, r[4] || '', r[5] || ''];
      if (r[6] === 1 && isNum(r[2]) && isNum(r[3])) b.push(1);
      return JSON.stringify(b);
    };
    for (const { abbr: a } of PLATES) {
      const raw = m.p[a];
      const r = Array.isArray(raw) && isNum(raw[1]) && (raw[0] === 0 || isTs(raw[0])) ? raw : null;
      const L = liveMt(g, a);
      if (!r) { if (L) behind = true; continue; }
      const R = r[1];
      const lf = !!g.found[a], rf = !!r[0];
      const before = liveBody(g, a);
      if (lf && rf) {
        // Found on both: the earliest sighting wins; for the same sighting, the newest edit (or, on a tie, the larger body).
        // A pin someone moved by hand also moves its time, so there the newest edit wins.
        const rb = remoteBody(r);
        const handMoved = r[6] === 1 || !!(g.locs[a] && g.locs[a].moved);
        if (handMoved ? (R > L || (R === L && rb > before)) : (r[0] < g.found[a] || (r[0] === g.found[a] && (R > L || (R === L && rb > before))))) setFrom(a, r);
        g.mt[a] = Math.max(L, R);
      } else if (R > L || (R === L && rf && !lf)) {
        setFrom(a, r);
        g.mt[a] = R;
      } else if (L > R || lf !== rf) {
        behind = true;
        continue;
      }
      const after = liveBody(g, a);
      if (after !== before) changes.push({ abbr: a, found: !!g.found[a], was: !!before, by: (g.notes[a] || {}).by || '' });
      if (after !== remoteBody(r) || g.mt[a] !== R) behind = true;
    }
    const pick = (lv, lt, rv, rt, set) => {
      if ((rt || 0) > (lt || 0) || ((rt || 0) === (lt || 0) && String(rv) > String(lv))) { set(rv, rt || null); return 0; }
      return (lt || 0) > (rt || 0) || String(lv) !== String(rv) ? 1 : 0;
    };
    if (pick(g.name || '', g.nmt, typeof m.n === 'string' ? m.n.trim().slice(0, 60) : '', isTs(m.nm) ? m.nm : 0, (v, t) => { g.name = v; g.nmt = t; })) behind = true;
    if (pick(g.endedAt || 0, g.emt, isTs(m.e) ? m.e : 0, isTs(m.em) ? m.em : 0, (v, t) => { g.endedAt = v || null; g.emt = t; })) behind = true;
    if (typeof m.r === 'string' || isTs(m.rm)) {
      let rf = null, rt = null;
      try { const x = JSON.parse(m.r || '[null,null]'); rf = sanitizePlace(x[0]); rt = sanitizePlace(x[1]); } catch (e) { /* ignore */ }
      const theirs = rf || rt ? JSON.stringify([rf, rt]) : '';
      if (pick(routeEnds(g), g.rmt, theirs, isTs(m.rm) ? m.rm : 0, (v, t) => { g.from = rf; g.to = rt; g.rmt = t; })) behind = true;
    } else if (g.rmt) behind = true;
    if (isTs(m.s) && (!g.startedAt || m.s < g.startedAt)) g.startedAt = m.s;
    else if (g.startedAt && g.startedAt !== m.s) behind = true;
    if (retimed) { try { renumberFinds(g); } catch (e) { /* map data not ready: filled in later */ } }
    return { game: sanitizeGame(g), changes, behind };
  }


  /* ----- Sharing the GPS route in a live trip -----
   * The route is too big for one relay message (4 KB), so it travels in chunks: points as
   * differences from the one before (milliseconds, and 1/10,000 of a degree). Each phone also
   * sends a digest of the route, one [count, checksum] per hour; a phone that has points the
   * other lacks sends those hours. Both end up with the same route: every point either phone recorded. */
  const TRACK_CHUNK = 380;
  function encodeTrackChunk(points) {
    const pts = points.slice(0, TRACK_CHUNK);
    if (!pts.length) return null;
    const out = [];
    let pt = pts[0][0], pa = 0, po = 0;
    pts.forEach((p, i) => {
      const la = Math.round(p[1] * 1e4), lo = Math.round(p[2] * 1e4);
      out.push(i ? p[0] - pt : 0, la - pa, lo - po);
      pt = p[0]; pa = la; po = lo;
    });
    return { a: pts[0][0], p: out };
  }
  function decodeTrackChunk(c) {
    if (!c || !isTs(c.a) || !Array.isArray(c.p) || c.p.length % 3 || c.p.length > TRACK_CHUNK * 3 + 3) return [];
    const out = [];
    let t = c.a, la = 0, lo = 0;
    for (let i = 0; i < c.p.length; i += 3) {
      const [dt, da, dn] = [c.p[i], c.p[i + 1], c.p[i + 2]];
      if (![dt, da, dn].every((v) => Number.isInteger(v))) return [];
      t += i ? dt : 0; la += da; lo += dn;
      const lat = la / 1e4, lon = lo / 1e4;
      if (isTs(t) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) out.push([t, lat, lon]);
    }
    return out;
  }
  const hourOf = (t) => Math.floor(t / 36e5);
  /** [first hour, count, checksum, count, checksum, …] for the last week of the route. */
  function trackDigest(track) {
    if (!track.length) return null;
    let first = Infinity, last = -Infinity;
    track.forEach((p) => { const h = hourOf(p[0]); if (h < first) first = h; if (h > last) last = h; });
    if (!Number.isFinite(first) || !Number.isFinite(last)) return null;
    const h0 = Math.max(first, last - 167);
    const cells = new Array((last - h0 + 1) * 2).fill(0);
    track.forEach((p) => {
      const h = hourOf(p[0]);
      if (h < h0) return;
      const i = (h - h0) * 2;
      cells[i]++;
      cells[i + 1] = (cells[i + 1] + (p[0] % 65521) * 31 + 7) % 65521;
    });
    return [h0].concat(cells);
  }
  /** Hours (from the digest's range) where this route differs from the other phone's. */
  function trackHoursToSend(track, digest) {
    const mine = trackDigest(track);
    if (!mine) return [];
    const theirs = new Map();
    if (Array.isArray(digest) && isNum(digest[0])) for (let i = 1; i + 1 < digest.length; i += 2) theirs.set(digest[0] + (i - 1) / 2, digest[i] + ':' + digest[i + 1]);
    const out = [];
    for (let i = 1; i + 1 < mine.length; i += 2) {
      const h = mine[0] + (i - 1) / 2;
      if (!mine[i]) continue;
      if ((theirs.get(h) || '0:0') !== mine[i] + ':' + mine[i + 1]) out.push(h);
    }
    return out;
  }
  /** Adds route points from another phone. Returns how many were new. */
  function mergeTrackPoints(game, points) {
    if (!points.length) return 0;
    const have = new Set(game.track.map((p) => p[0]));
    const add = points.filter((p) => !have.has(p[0]) && (have.add(p[0]), true));
    if (!add.length) return 0;
    game.track = game.track.concat(add.map((p) => [p[0], round(p[1], 4), round(p[2], 4)])).sort((a, b) => a[0] - b[0]);
    if (game.track.length > MAX_TRACK) game.track = game.track.slice(-MAX_TRACK);
    return add.length;
  }

  /** Live-trip encryption: AES-GCM with the key from the share link. The relay only ever sees ciphertext. */
  const LiveCrypto = {
    async key(k) { return crypto.subtle.importKey('raw', b64urlDecode(k), 'AES-GCM', false, ['encrypt', 'decrypt']); },
    newKey() { return b64urlEncode(crypto.getRandomValues(new Uint8Array(16))); },
    newTopic() { return 'lpg-' + b64urlEncode(crypto.getRandomValues(new Uint8Array(15))); },
    async seal(k, obj) {
      let data = new TextEncoder().encode(JSON.stringify(obj));
      let flag = 0;
      if (typeof CompressionStream !== 'undefined') {
        data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
        flag = 1;
      }
      const plain = new Uint8Array(data.length + 1);
      plain[0] = flag; plain.set(data, 1);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await LiveCrypto.key(k), plain));
      const out = new Uint8Array(12 + ct.length);
      out.set(iv); out.set(ct, 12);
      return 'L1.' + b64urlEncode(out);
    },
    async open(k, text) {
      if (typeof text !== 'string' || !text.startsWith('L1.')) return null;
      try {
        const buf = b64urlDecode(text.slice(3));
        const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, await LiveCrypto.key(k), buf.slice(12)));
        let data = plain.slice(1);
        if (plain[0] === 1) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        return JSON.parse(new TextDecoder().decode(data));
      } catch (e) { return null; }
    },
  };

  /** Reads an exported backup file (or a pasted link). Throws on failure. Returns { game, games }. */
  function parseBackup(text) {
    const str = String(text || '').trim();
    if (!str) throw new Error('The file is empty.');
    const notOurs = "This doesn't look like a License Plate Game backup.";
    if (str[0] !== '{') {
      const g = parseGameLink(str);
      if (g) return { game: g, games: [] };
      throw new Error(notOurs);
    }
    let data;
    try { data = JSON.parse(str); } catch (e) { throw new Error("This backup file is damaged and can't be read."); }
    if (!data || typeof data !== 'object') throw new Error(notOurs);
    const g = data.game || (data.found ? data : null);
    if (!g || typeof g !== 'object' || !g.found) throw new Error(notOurs);
    const games = Array.isArray(data.games) ? data.games.filter((x) => x && typeof x === 'object').map(sanitizeGame) : [];
    return { game: sanitizeGame(g), games };
  }
  const parseBackupText = (text) => parseBackup(text).game;

  function makeBackup(state, now) {
    return {
      app: 'plate-spotter',
      schema: SCHEMA_VERSION,
      exportedAt: new Date(now).toISOString(),
      game: clone(state.game),
      games: clone(state.games),
    };
  }

  /* ---------- Stats and formatting ---------- */

  function sameDay(a, b) {
    const x = new Date(a), y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  }

  function computeStats(game, now) {
    const entries = Object.entries(game.found).sort((a, b) => a[1] - b[1]);
    const n = entries.length;
    const us = entries.filter(([a]) => PLATE_BY_ABBR[a].country === 'US').length;
    const starts = [game.startedAt, entries.length ? entries[0][1] : null].filter(isTs);
    const startedAt = starts.length ? Math.min(...starts) : null;
    return {
      found: n,
      total: TOTAL,
      remaining: TOTAL - n,
      percent: Math.round((n / TOTAL) * 100),
      us, usTotal: PLATES.filter((p) => p.country === 'US').length,
      canada: entries.filter(([a]) => PLATE_BY_ABBR[a].country === 'Canada').length, canadaTotal: PLATES.filter((p) => p.country === 'Canada').length,
      first: n ? { abbr: entries[0][0], ts: entries[0][1] } : null,
      latest: n ? { abbr: entries[n - 1][0], ts: entries[n - 1][1] } : null,
      today: entries.filter(([, ts]) => sameDay(ts, now)).length,
      startedAt,
      runningMs: startedAt ? Math.max(0, now - startedAt) : null,
    };
  }

  function formatTime(ts) {
    return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  /** "Today 2:14 PM", "Yesterday 9:02 AM", "Dec 8", "Dec 8, 2025". */
  function formatFoundTime(ts, now) {
    if (sameDay(ts, now)) return 'Today ' + formatTime(ts);
    const y = new Date(now); y.setDate(y.getDate() - 1);
    if (sameDay(ts, y.getTime())) return 'Yesterday ' + formatTime(ts);
    const d = new Date(ts);
    const opts = { month: 'short', day: 'numeric' };
    if (d.getFullYear() !== new Date(now).getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString(undefined, opts);
  }

  function formatDuration(ms) {
    if (ms == null) return '—';
    const min = Math.floor(ms / 60000);
    if (min < 1) return 'Just started';
    const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
    if (d) return plural(d, 'day') + (h ? ', ' + plural(h, 'hr').replace('hrs', 'hr') : '');
    if (h) return h + ' hr' + (m ? ' ' + m + ' min' : '');
    return m + ' min';
  }

  /* ---------- Geography (offline map, places, distances) ---------- */
  const Geo = (function () {
    const D2R = Math.PI / 180;

    function decodeLine(str) {
      const pts = [];
      let i = 0, lat = 0, lon = 0;
      const next = () => {
        let res = 0, shift = 0, b;
        do { b = str.charCodeAt(i++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
        return res & 1 ? ~(res >> 1) : res >> 1;
      };
      while (i < str.length) { lat += next(); lon += next(); pts.push([lon / 100, lat / 100]); }
      return pts;
    }

    function albers(lon0, lat0, p1, p2) {
      const s1 = Math.sin(p1 * D2R), s2 = Math.sin(p2 * D2R);
      const n = (s1 + s2) / 2;
      const C = Math.cos(p1 * D2R) ** 2 + 2 * n * s1;
      const rho0 = Math.sqrt(C - 2 * n * Math.sin(lat0 * D2R)) / n;
      return (lon, lat) => {
        const th = n * (lon - lon0) * D2R;
        const rho = Math.sqrt(Math.max(0, C - 2 * n * Math.sin(lat * D2R))) / n;
        return [rho * Math.sin(th), -(rho0 - rho * Math.cos(th))];
      };
    }

    // Like a classic US map: lower 48 + Canada in one projection, Alaska and Hawaii as insets.
    const K = 1000;
    const pMain = albers(-96, 38.7, 29.5, 45.5);
    const pAK = albers(-154, 58.5, 55, 65);
    const pHI = albers(-157, 19.9, 8, 18);
    const INSET_AK = { x: -0.307 * K, y: 0.201 * K, k: 0.35 * K };
    const INSET_HI = { x: -0.205 * K, y: 0.212 * K, k: K };
    const projMain = (lon, lat) => { const [x, y] = pMain(lon, lat); return [x * K, y * K]; };
    const projAK = (lon, lat) => { const [x, y] = pAK(lon, lat); return [INSET_AK.x + x * INSET_AK.k, INSET_AK.y + y * INSET_AK.k]; };
    const projHI = (lon, lat) => { const [x, y] = pHI(lon, lat); return [INSET_HI.x + x * INSET_HI.k, INSET_HI.y + y * INSET_HI.k]; };

    let data = null, regions = [], byCode = {}, lakes = [], cities = [];

    function ringBox(r) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return [x0, y0, x1, y1];
    }

    function load(d) {
      d = d || root.PLATE_MAP_DATA;
      if (data || !d) return !!data;
      data = d;
      regions = d.regions.map((r) => {
        const rings = r.r.map(decodeLine);
        const proj = r.c === 'AK' ? projAK : r.c === 'HI' ? projHI : projMain;
        return { code: r.c, name: r.n, kind: r.k, rings, boxes: rings.map(ringBox), proj };
      });
      regions.forEach((r) => { byCode[r.code] = r; });
      lakes = d.lakes.map(decodeLine);
      cities = d.cities.map(([name, region, lon, lat, rank]) => ({ name, region, lon, lat, rank }));
      return true;
    }

    function inRing(lon, lat, ring) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }

    /** Which state/province a point is in (US, Canada, or Mexico as a whole), or null. */
    function regionAt(lon, lat) {
      for (const r of regions) {
        let inside = false;
        r.rings.forEach((ring, i) => {
          const b = r.boxes[i];
          if (lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3] && inRing(lon, lat, ring)) inside = !inside;
        });
        if (inside) return r.code;
      }
      return null;
    }

    /** Like regionAt, but a point just off the coast (or on a simplified border) still counts. */
    const nearCache = new Map();
    function regionNear(lon, lat) {
      if (!load()) return null;
      const key = lon.toFixed(3) + ',' + lat.toFixed(3);
      if (nearCache.has(key)) return nearCache.get(key);
      let code = regionAt(lon, lat);
      if (!code) {
        const cl = Math.cos(lat * D2R);
        let best = 0.3 ** 2; // about 30 km
        for (const r of regions) {
          r.rings.forEach((ring, i) => {
            const b = r.boxes[i];
            if (lon < b[0] - 0.5 || lon > b[2] + 0.5 || lat < b[1] - 0.5 || lat > b[3] + 0.5) return;
            for (const [x, y] of ring) {
              const d = ((x - lon) * cl) ** 2 + (y - lat) ** 2;
              if (d < best) { best = d; code = r.code; }
            }
          });
        }
      }
      if (nearCache.size > 5000) nearCache.clear();
      nearCache.set(key, code);
      return code;
    }


    function nearestCity(lon, lat) {
      if (!load()) return null;
      let best = null, bestD = Infinity;
      for (const c of cities) {
        const d = distanceKm(lon, lat, c.lon, c.lat);
        // Prefer bigger places a little, so "near Atlanta" wins over a tiny town 3 km closer.
        const score = d + c.rank * 1.5;
        if (score < bestD) { bestD = score; best = Object.assign({ km: d }, c); }
      }
      return best;
    }

    /** Projects lon/lat to map units, using the Alaska/Hawaii insets where needed. */
    function project(lon, lat) {
      if (lat > 51 && lon < -129.5 && (lon < -141 || regionNear(lon, lat) === 'AK')) return projAK(lon, lat);
      if (lat > 18 && lat < 23 && lon > -161 && lon < -154) return projHI(lon, lat);
      return projMain(lon, lat);
    }

    function pathFor(code) {
      const r = byCode[code];
      if (!r) return '';
      return r.rings.map((ring) => 'M' + ring.map(([lon, lat]) => r.proj(lon, lat).map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z').join('');
    }
    function lakePaths() {
      return lakes.map((ring) => 'M' + ring.map(([lon, lat]) => projMain(lon, lat).map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z');
    }

    /** Bounding box of a region in map units. */
    function boxOf(code) {
      const r = byCode[code];
      if (!r) return null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      r.rings.forEach((ring) => ring.forEach(([lon, lat]) => {
        const [x, y] = r.proj(lon, lat);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }));
      return [x0, y0, x1, y1];
    }

    return {
      boxOf,
      load, ready: () => load(), regionAt, regionNear, projMain, distanceKm, nearestCity, project, pathFor, lakePaths,
      regions: () => regions, cities: () => cities,
      centroid: (code) => (load() && data.centroids[code]) || null,
      regionName: (code) => (byCode[code] ? byCode[code].name : code),
      insets: () => ({ ak: INSET_AK, hi: INSET_HI }),
    };
  })();

  /* ---------- Trip recap (pure: used by the map, detail pages and recap) ---------- */

  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };

  /** Every find in order, with everything worth showing about it. */
  function describeFinds(game) {
    const list = Object.entries(game.found).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    const start = list.length ? Math.min(list[0][1], game.startedAt || Infinity) : game.startedAt;
    let prev = null;
    return list.map(([abbr, ts], i) => {
      const loc = game.locs[abbr] || null;
      const item = {
        abbr, ts, n: i + 1, loc,
        prev: prev ? prev.abbr : null,
        gapMs: prev ? ts - prev.ts : null,
        day: start ? Math.round((startOfDay(ts) - startOfDay(start)) / 864e5) + 1 : 1,
        note: game.notes[abbr] || null,
        where: null, near: null, homeKm: null, inHome: false,
      };
      if (loc && Geo.ready()) {
        item.where = Geo.regionNear(loc.lon, loc.lat);
        item.near = Geo.nearestCity(loc.lon, loc.lat);
        item.inHome = item.where === abbr;
        const c = Geo.centroid(abbr);
        if (c) item.homeKm = item.inHome ? 0 : distanceKm(c[0], c[1], loc.lon, loc.lat);
      }
      prev = item;
      return item;
    });
  }

  const pad2 = (v) => String(v).padStart(2, '0');
  /** Fills in each find's record with what can be worked out from the trip: its number, day,
   *  the plate before it, how far you'd driven, and where you were. A detail is worked out
   *  once and then kept, so it stays as it was at the time even if the trip changes later.
   *  Returns true if anything was added. */
  function fillFindInfo(game) {
    const abbrs = Object.keys(game.found);
    const needs = (a) => {
      const i = game.info[a];
      return !i || !('n' in i) || (game.locs[a] && !i.geo && Geo.ready());
    };
    if (!abbrs.some(needs)) return false;
    const finds = describeFinds(game);
    let cum = null;
    const kmAt = (ts) => {
      if (!cum) {
        cum = [];
        let km = 0, prev = null;
        routePoints(game).forEach((p) => { if (prev) km += distanceKm(prev.lon, prev.lat, p.lon, p.lat); cum.push([p.t, km]); prev = p; });
      }
      let best = null;
      for (const [t, km] of cum) { if (t > ts) break; best = km; }
      return best;
    };
    let changed = false;
    finds.forEach((f) => {
      if (!needs(f.abbr)) return;
      const i = Object.assign({}, game.info[f.abbr]);
      if (!('n' in i)) {
        if (!i.how) i.later = 1; // worked out after the fact, for plates found before records were kept
        const d = new Date(f.ts);
        i.n = f.n;
        i.day = f.day;
        i.of = TOTAL;
        if (f.prev) { i.prev = f.prev; i.gapS = Math.round(f.gapMs / 1000); }
        i.local = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
        i.wd = d.toLocaleDateString('en-US', { weekday: 'long' });
        if (game.name && !('trip' in i)) i.trip = game.name;
        const km = kmAt(f.ts);
        if (km != null) i.kmSoFar = round(km, 2);
        if (game.startedAt && f.ts >= game.startedAt) i.sinceStartS = Math.round((f.ts - game.startedAt) / 1000);
      }
      if (f.loc && !i.geo && Geo.ready()) {
        i.geo = 1;
        i.inState = f.where || '';
        i.inHome = !!f.inHome;
        if (f.homeKm != null) i.homeKm = round(f.homeKm, 1);
        if (f.near) {
          i.town = f.near.name;
          if (f.near.region) i.townState = f.near.region;
          if (isNum(f.near.km)) i.townKm = round(f.near.km, 1);
        }
      }
      game.info[f.abbr] = i;
      changed = true;
    });
    return changed;
  }

  /** Recorded GPS points plus each find's location, in time order. */
  /** The recorded route without GPS spikes: a lone fix that jumps away and straight back. */
  function cleanTrack(track) {
    const pts = track.map((p) => ({ t: p[0], lat: p[1], lon: p[2] }));
    if (pts.length < 3) return pts;
    const kmh = (a, b) => distanceKm(a.lon, a.lat, b.lon, b.lat) / Math.max(1 / 3600, (b.t - a.t) / 36e5);
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = out[out.length - 1], p = pts[i], c = pts[i + 1];
      const spike = kmh(a, p) > 250 && kmh(p, c) > 250 && distanceKm(a.lon, a.lat, c.lon, c.lat) < distanceKm(a.lon, a.lat, p.lon, p.lat) * 0.5;
      if (!spike) out.push(p);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  /** The points the route is drawn through: the GPS route, plus plates found before it started or after it ended
   *  (or every plate with a location, when there's no GPS route). Plates found during the GPS route aren't route
   *  points: their pins sit on it, and an estimated stretch of road isn't broken up by them. */
  function basePoints(game) {
    const pts = cleanTrack(game.track);
    const t0 = pts.length >= 2 ? pts[0].t : Infinity, t1 = pts.length >= 2 ? pts[pts.length - 1].t : -Infinity;
    for (const [a, l] of Object.entries(game.locs)) {
      const t = game.found[a];
      if ((!l.approx || !game.track.length) && (t < t0 || t > t1)) pts.push({ t, lat: l.lat, lon: l.lon, abbr: a });
    }
    pts.sort((x, y) => x.t - y.t);
    return withAnchors(game, pts);
  }

  /* The trip's starting point and destination join the route: the drive from the start to the first
   * recorded point, and (once the trip is finished) from the last one to the destination. Their times
   * come from the road route's driving time, or about 80 km/h as the crow flies until that's known. */
  const anchorKey = (pl) => pl.lat.toFixed(3) + ',' + pl.lon.toFixed(3);
  function withAnchors(game, pts) {
    if (!pts.length || (!game.from && !game.to)) return pts;
    const fills = game.fills || {};
    const durMs = (a, b, key) => {
      const f = fills[key];
      if (f && f.p && f.s) return f.s * 1000;
      return Math.max(60000, (distanceKm(a.lon, a.lat, b.lon, b.lat) * 1.25 / 80) * 36e5);
    };
    const out = pts.slice();
    if (game.from) {
      const first = pts[0];
      const key = 'S' + anchorKey(game.from) + '_' + first.t;
      out.unshift({ t: Math.round(first.t - durMs(game.from, first, key)), lat: game.from.lat, lon: game.from.lon, anchor: 'start' });
    }
    if (game.to && game.endedAt) {
      const last = pts[pts.length - 1];
      const key = last.t + '_E' + anchorKey(game.to);
      out.push({ t: Math.round(last.t + durMs(last, game.to, key)), lat: game.to.lat, lon: game.to.lon, anchor: 'end' });
    }
    return out;
  }

  /** The route: recorded points, with any gaps (app closed) filled in along the roads you most likely took. */
  function routePoints(game) {
    return withFills(game, basePoints(game));
  }

  /* ----- Filling gaps along roads -----
   * While the app is closed nothing is recorded, so the route has gaps. A gap is filled with the driving
   * route between its two ends (from a route server), timed so the drive ends when you reopened the app.
   * Filled stretches are marked est (estimated). */
  const GAP_MIN_KM = 2, GAP_MIN_MS = 75000, GAP_MAX_KM = 1500;
  const gapKey = (a, b) => (a.anchor === 'start' ? 'S' + anchorKey(a) + '_' + b.t : b.anchor === 'end' ? a.t + '_E' + anchorKey(b) : a.t + '-' + b.t);
  const FILL_KEY_RE = /^(\d+-\d+|S-?\d+\.\d+,-?\d+\.\d+_\d+|\d+_E-?\d+\.\d+,-?\d+\.\d+)$/;
  // Gaps are looked for in exactly the points the route is drawn through, so every filled gap shows.
  const gapSource = (game) => basePoints(game);

  /** Gaps worth filling: you moved 3+ km over 4+ minutes with nothing recorded in between. */
  function findGaps(game) {
    const pts = gapSource(game);
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const km = distanceKm(a.lon, a.lat, b.lon, b.lat);
      const dt = b.t - a.t;
      const anchor = !!(a.anchor || b.anchor);
      if (anchor) { if (km >= GAP_MIN_KM && km <= GAP_MAX_KM) out.push({ key: gapKey(a, b), a, b, km, anchor }); continue; }
      if (km < GAP_MIN_KM || dt < GAP_MIN_MS || km > GAP_MAX_KM) continue;
      if (km / (dt / 36e5) > 250) continue; // faster than a car: a GPS glitch or a merged game
      out.push({ key: gapKey(a, b), a, b, km });
    }
    return out;
  }

  /** Inserts the filled-in road points between the ends of each filled gap. */
  function withFills(game, pts) {
    const fills = game.fills || {};
    if (!Object.keys(fills).length || pts.length < 2) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const f = fills[gapKey(a, b)];
      if (f && f.p) {
        const n = f.p.length / 2;
        const cum = [0];
        for (let j = 1; j < n; j++) cum.push(cum[j - 1] + distanceKm(f.p[j * 2 - 1], f.p[j * 2 - 2], f.p[j * 2 + 1], f.p[j * 2]));
        const total = cum[n - 1] || 1;
        // Assume you waited at the start and drove at the route's usual pace, arriving when the app reopened.
        const dep = Math.max(a.t, b.t - (f.s || 0) * 1000);
        for (let j = 0; j < n; j++) out.push({ t: Math.round(dep + ((b.t - dep) * cum[j]) / total), lat: f.p[j * 2], lon: f.p[j * 2 + 1], est: true });
      }
      out.push(b);
    }
    return out;
  }

  /** Decodes an encoded polyline (precision 6, as OSRM sends it) into [[lat, lon], ...]. */
  function decodePolyline(str, precision) {
    const f = 10 ** (precision || 6);
    const out = [];
    let i = 0, lat = 0, lon = 0;
    while (i < str.length) {
      for (let k = 0; k < 2; k++) {
        let shift = 0, result = 0, b;
        do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i <= str.length);
        const d = result & 1 ? ~(result >> 1) : result >> 1;
        if (k === 0) lat += d; else lon += d;
      }
      out.push([lat / f, lon / f]);
    }
    return out;
  }

  /** Keeps a route's shape with fewer points (Douglas-Peucker, tolerance in km). */
  function simplifyLine(pts, tolKm) {
    if (pts.length <= 2) return pts.slice();
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const kx = Math.cos((pts[0][0] * Math.PI) / 180) * 111.32, ky = 110.57;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [s, e] = stack.pop();
      const ax = pts[s][1] * kx, ay = pts[s][0] * ky, bx = pts[e][1] * kx, by = pts[e][0] * ky;
      const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      let best = -1, bestD = 0;
      for (let i = s + 1; i < e; i++) {
        const px = pts[i][1] * kx, py = pts[i][0] * ky;
        let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
        if (d > bestD) { bestD = d; best = i; }
      }
      if (best > 0 && bestD > tolKm) { keep[best] = 1; stack.push([s, best], [best, e]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  /** Turns a route server answer into a stored fill, or null if it doesn't look like the trip you made. */
  function makeFill(gap, route) {
    if (!route || typeof route.geometry !== 'string' || !isNum(route.distance)) return null;
    const km = route.distance / 1000;
    // A route far longer than the straight line (a ferry, a closed road) is more likely wrong than right.
    if (km > gap.km * 3 + 10) return null;
    // A trip that would need you to average over 160 km/h isn't the road you took.
    if (!gap.anchor && isNum(route.duration) && km / Math.max(1 / 60, (gap.b.t - gap.a.t) / 36e5) > 160) return null;
    let pts = simplifyLine(decodePolyline(route.geometry, 6), 0.012);
    if (pts.length > 4000) pts = pts.filter((_, i) => i % Math.ceil(pts.length / 4000) === 0 || i === pts.length - 1);
    if (pts.length < 2) return null;
    const p = [];
    pts.forEach(([la, lo]) => p.push(round(la, 5), round(lo, 5)));
    return { p, km: round(km, 2), s: isNum(route.duration) ? Math.round(route.duration) : 0 };
  }

  function routeDistanceKm(pts) {
    let km = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = distanceKm(pts[i - 1].lon, pts[i - 1].lat, pts[i].lon, pts[i].lat);
      const h = Math.max(1 / 60, (pts[i].t - pts[i - 1].t) / 36e5);
      if (d > 5 && d / h > 250) continue; // a jump faster than any car: GPS glitch or a merged game
      km += d;
    }
    return km;
  }

  function computeRecap(game, now) {
    const finds = describeFinds(game);
    const n = finds.length;
    const first = finds[0] || null, last = finds[n - 1] || null;
    const start = [game.startedAt, first && first.ts].filter(isTs);
    const startedAt = start.length ? Math.min(...start) : null;
    const endedAt = game.endedAt || null;
    const pts = routePoints(game);
    const trip = analyzeTrip(game);
    // A finished trip ends when it was finished; one in progress, at its latest find or GPS point.
    const lastSeen = Math.max(last ? last.ts : 0, pts.length ? pts[pts.length - 1].t : 0);
    const end = endedAt || lastSeen || now;
    void now;

    const regions = new Set();
    if (Geo.ready()) {
      let lastKey = '';
      pts.forEach((p) => {
        const key = p.lat.toFixed(2) + ',' + p.lon.toFixed(2);
        if (key === lastKey) return;
        lastKey = key;
        const r = Geo.regionNear(p.lon, p.lat);
        if (r) regions.add(r);
      });
    }

    const byDay = new Map();
    finds.forEach((f) => byDay.set(dayKey(f.ts), (byDay.get(dayKey(f.ts)) || []).concat(f)));
    let bestDay = null;
    byDay.forEach((list) => { if (!bestDay || list.length > bestDay.count) bestDay = { ts: list[0].ts, count: list.length }; });

    let fastest = null, longest = null;
    finds.forEach((f) => {
      if (f.gapMs == null) return;
      if (!fastest || f.gapMs < fastest.ms) fastest = { a: f.prev, b: f.abbr, ms: f.gapMs };
      if (!longest || f.gapMs > longest.ms) longest = { a: f.prev, b: f.abbr, ms: f.gapMs };
    });

    const located = finds.filter((f) => f.homeKm != null);
    const farthest = located.reduce((m, f) => (!m || f.homeKm > m.homeKm ? f : m), null);
    const hours = new Array(24).fill(0);
    finds.forEach((f) => { hours[new Date(f.ts).getHours()]++; });
    const busiestHour = n ? hours.indexOf(Math.max(...hours)) : null;
    const spotters = {};
    finds.forEach((f) => { if (f.note && f.note.by) { const k = f.note.by; spotters[k] = (spotters[k] || 0) + 1; } });

    return {
      finds, found: n, total: TOTAL, percent: Math.round((n / TOTAL) * 100),
      complete: n === TOTAL, finished: !!endedAt,
      startedAt, endedAt, durationMs: startedAt ? Math.max(0, end - startedAt) : null,
      days: startedAt ? Math.round((startOfDay(end) - startOfDay(startedAt)) / 864e5) + 1 : 0,
      distanceKm: routeDistanceKm(pts), route: pts, trip,
      regions: [...regions].sort((a, b) => (PLATE_BY_ABBR[a] ? PLATE_BY_ABBR[a].name : a).localeCompare(PLATE_BY_ABBR[b] ? PLATE_BY_ABBR[b].name : b)),
      bestDay, fastest, longest, farthest,
      homeFinds: finds.filter((f) => f.inHome).length,
      located: finds.filter((f) => f.loc).length,
      canada: finds.filter((f) => PLATE_BY_ABBR[f.abbr].country === 'Canada').length,
      busiestHour, busiestCount: busiestHour == null ? 0 : hours[busiestHour],
      spotters: Object.entries(spotters).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      first, last,
    };
  }

  /** Splits the route into drives and stops (gas, food, overnight). Uses only the GPS points. */
  function analyzeTrip(game) {
    // The recorded route is steadier than find locations (two fixes seconds apart can look like a burst of speed).
    const pts = withFills(game, gapSource(game));
    const stops = [], drives = [];
    if (pts.length < 2) return { stops, drives, topKmh: null, avgKmh: null, drivingMs: 0 };
    const isJump = (a, b) => {
      const d = distanceKm(a.lon, a.lat, b.lon, b.lat);
      const h = Math.max(1 / 60, (b.t - a.t) / 36e5);
      return d > 5 && d / h > 250;
    };
    // A stop: the next point is 12+ minutes later but barely moved (parked, or the app was closed while parked).
    let cur = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const km = distanceKm(a.lon, a.lat, b.lon, b.lat);
      const dt = b.t - a.t;
      // Parked (barely moved), or the app was closed for a while and you moved only a little (to the hotel, say).
      const still = dt >= 12 * 60000 && (km <= 1.5 || (dt >= 45 * 60000 && km / (dt / 36e5) < 20));
      if (still) {
        if (cur && cur.endIdx === i - 1) { cur.end = b.t; cur.endIdx = i; } else { cur = { start: a.t, end: b.t, lat: a.lat, lon: a.lon, startIdx: i - 1, endIdx: i }; stops.push(cur); }
      }
    }
    stops.forEach((s) => {
      const ms = s.end - s.start;
      const h0 = new Date(s.start).getHours(), crossesNight = !sameDay(s.start, s.end) || h0 >= 21 || h0 < 5;
      s.ms = ms;
      s.kind = ms >= 5 * 36e5 || (crossesNight && ms >= 3 * 36e5) ? 'overnight' : ms >= 35 * 60000 ? 'long' : 'short';
    });
    // Drives: the stretches between stops.
    let from = 0;
    const cut = stops.map((s) => [s.startIdx, s.endIdx]).concat([[pts.length - 1, pts.length - 1]]);
    cut.forEach(([si, ei]) => {
      if (si > from) {
        const seg = pts.slice(from, si + 1);
        let km = 0, moving = 0, top = 0;
        for (let i = 1; i < seg.length; i++) {
          const a = seg[i - 1], b = seg[i];
          if (isJump(a, b)) continue;
          const d = distanceKm(a.lon, a.lat, b.lon, b.lat);
          km += d;
          moving += b.t - a.t;
        }
        // Top speed over any stretch of 2+ km (smooths out GPS jitter).
        let j = 0, acc = 0;
        const step = [];
        // Estimated (filled-in) stretches don't count toward top speed: only real GPS readings do.
        for (let i = 1; i < seg.length; i++) step.push(isJump(seg[i - 1], seg[i]) || seg[i].est || seg[i].anchor || seg[i - 1].anchor ? null : distanceKm(seg[i - 1].lon, seg[i - 1].lat, seg[i].lon, seg[i].lat));
        for (let i = 0; i < step.length; i++) {
          if (step[i] == null) { j = i + 1; acc = 0; continue; }
          acc += step[i];
          while (acc - step[j] >= 2 && j < i) { acc -= step[j]; j++; }
          const dt = (seg[i + 1].t - seg[j].t) / 36e5;
          if (acc >= 2 && dt >= 1 / 60) top = Math.max(top, acc / dt);
        }
        if (km >= 0.5 && moving > 0) {
          drives.push({ start: seg[0].t, end: seg[seg.length - 1].t, km, ms: moving, avgKmh: km / (moving / 36e5), topKmh: top ? Math.min(top, 200) : null, est: seg.some((q) => q.est),
            from: { lat: seg[0].lat, lon: seg[0].lon }, to: { lat: seg[seg.length - 1].lat, lon: seg[seg.length - 1].lon } });
          if (seg.some((q) => q.anchor)) drives[drives.length - 1].est = true;
        }
      }
      from = ei;
    });
    stops.forEach((s) => { delete s.startIdx; delete s.endIdx; });
    const drivingMs = drives.reduce((a, d) => a + d.ms, 0);
    const totalKm = drives.reduce((a, d) => a + d.km, 0);
    const tops = drives.map((d) => d.topKmh).filter((v) => v);
    return { stops, drives, drivingMs, topKmh: tops.length ? Math.max(...tops) : null, avgKmh: drivingMs ? totalKm / (drivingMs / 36e5) : null };
  }

  /** Day-by-day timeline: drives, stops and the plates found during each. */
  function buildTimeline(game) {
    const a = analyzeTrip(game);
    const finds = describeFinds(game);
    const items = a.drives.map((d) => Object.assign({ type: 'drive' }, d)).concat(a.stops.map((s) => Object.assign({ type: 'stop' }, s)));
    items.sort((x, y) => x.start - y.start);
    const used = new Set();
    items.forEach((it) => {
      it.plates = finds.filter((f) => !used.has(f.abbr) && f.ts >= it.start - 60000 && f.ts <= it.end + 60000).map((f) => f.abbr);
      it.plates.forEach((x) => used.add(x));
    });
    // Plates found with no route around them (location off, or the app opened just to log one).
    finds.filter((f) => !used.has(f.abbr)).forEach((f) => items.push({ type: 'find', start: f.ts, end: f.ts, plates: [f.abbr] }));
    items.sort((x, y) => x.start - y.start);
    const days = [];
    items.forEach((it) => {
      const k = dayKey(it.start);
      let d = days[days.length - 1];
      if (!d || d.key !== k) { d = { key: k, ts: it.start, items: [], km: 0, plates: 0 }; days.push(d); }
      d.items.push(it);
      if (it.type === 'drive') d.km += it.km;
      d.plates += it.plates.length;
    });
    return { days, analysis: a };
  }

  function formatDistance(km, units) {
    if (km == null) return '—';
    const v = units === 'km' ? km : km * 0.621371;
    const u = units === 'km' ? ' km' : ' mi';
    if (v < 10) return (Math.round(v * 10) / 10) + u;
    return Math.round(v).toLocaleString('en-US') + u;
  }

  function formatHourRange(h) {
    const ap = (x) => (x % 24 < 12 ? ' AM' : ' PM');
    const n = (x) => (x % 12 || 12);
    return ap(h) === ap(h + 1) ? n(h) + '–' + n(h + 1) + ap(h) : n(h) + ap(h) + '–' + n(h + 1) + ap(h + 1);
  }

  /* ---------- QR code generator (byte mode, versions 1–40) ----------
   * Written from the ISO/IEC 18004 algorithm (same structure as the well-known
   * public-domain reference implementations). No external code. */
  const QR = (function () {
    const ECC_CODEWORDS = [
      [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
      [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
      [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
      [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    ];
    const ECC_BLOCKS = [
      [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
      [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
      [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
      [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
    ];
    const FORMAT_ECL = [1, 0, 3, 2]; // L, M, Q, H

    function rawModules(ver) {
      let r = (16 * ver + 128) * ver + 64;
      if (ver >= 2) {
        const na = Math.floor(ver / 7) + 2;
        r -= (25 * na - 10) * na - 55;
        if (ver >= 7) r -= 36;
      }
      return r;
    }
    const dataCodewords = (ver, ecl) => Math.floor(rawModules(ver) / 8) - ECC_CODEWORDS[ecl][ver] * ECC_BLOCKS[ecl][ver];

    function gfMul(x, y) {
      let z = 0;
      for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
      }
      return z;
    }
    function rsDivisor(deg) {
      const r = new Array(deg).fill(0);
      r[deg - 1] = 1;
      let root = 1;
      for (let i = 0; i < deg; i++) {
        for (let j = 0; j < r.length; j++) {
          r[j] = gfMul(r[j], root);
          if (j + 1 < r.length) r[j] ^= r[j + 1];
        }
        root = gfMul(root, 0x02);
      }
      return r;
    }
    function rsRemainder(data, div) {
      const r = div.map(() => 0);
      for (const b of data) {
        const f = b ^ r.shift();
        r.push(0);
        div.forEach((c, i) => { r[i] ^= gfMul(c, f); });
      }
      return r;
    }
    function alignPositions(ver) {
      if (ver === 1) return [];
      const n = Math.floor(ver / 7) + 2;
      const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
      const res = [6];
      for (let pos = ver * 4 + 10; res.length < n; pos -= step) res.splice(1, 0, pos);
      return res;
    }

    function encode(text, eclName) {
      const bytes = Array.from(new TextEncoder().encode(text));
      const ecl = { L: 0, M: 1, Q: 2, H: 3 }[eclName || 'M'];
      let ver = 1;
      for (; ver <= 40; ver++) {
        const need = 4 + (ver <= 9 ? 8 : 16) + bytes.length * 8;
        if (need <= dataCodewords(ver, ecl) * 8) break;
      }
      if (ver > 40) throw new Error('Too much data for a QR code');

      // Data bits
      const bits = [];
      const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
      push(4, 4);
      push(bytes.length, ver <= 9 ? 8 : 16);
      bytes.forEach((b) => push(b, 8));
      const cap = dataCodewords(ver, ecl) * 8;
      push(0, Math.min(4, cap - bits.length));
      push(0, (8 - (bits.length % 8)) % 8);
      for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) push(pad, 8);
      const data = [];
      for (let i = 0; i < bits.length; i += 8) {
        let b = 0;
        for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
        data.push(b);
      }

      // Error correction and interleaving
      const nb = ECC_BLOCKS[ecl][ver];
      const eccLen = ECC_CODEWORDS[ecl][ver];
      const raw = Math.floor(rawModules(ver) / 8);
      const numShort = nb - (raw % nb);
      const shortLen = Math.floor(raw / nb);
      const div = rsDivisor(eccLen);
      const blocks = [];
      for (let i = 0, k = 0; i < nb; i++) {
        const len = shortLen - eccLen + (i < numShort ? 0 : 1);
        const dat = data.slice(k, k + len);
        k += len;
        const ecc = rsRemainder(dat, div);
        if (i < numShort) dat.push(0);
        blocks.push(dat.concat(ecc));
      }
      const final = [];
      for (let i = 0; i < blocks[0].length; i++) {
        blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= numShort) final.push(b[i]); });
      }

      // Matrix
      const size = ver * 4 + 17;
      let mod = Array.from({ length: size }, () => new Array(size).fill(false));
      const fn = Array.from({ length: size }, () => new Array(size).fill(false));
      const set = (x, y, d) => { mod[y][x] = d; fn[y][x] = true; };

      for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
      const finder = (cx, cy) => {
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            const d = Math.max(Math.abs(dx), Math.abs(dy));
            const x = cx + dx, y = cy + dy;
            if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
          }
        }
      };
      finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
      const ap = alignPositions(ver);
      const na = ap.length;
      for (let i = 0; i < na; i++) {
        for (let j = 0; j < na; j++) {
          if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) set(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
      const drawFormat = (mask) => {
        const d = (FORMAT_ECL[ecl] << 3) | mask;
        let rem = d;
        for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        const fb = ((d << 10) | rem) ^ 0x5412;
        const g = (i) => ((fb >>> i) & 1) === 1;
        for (let i = 0; i <= 5; i++) set(8, i, g(i));
        set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
        for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
        for (let i = 0; i < 8; i++) set(size - 1 - i, 8, g(i));
        for (let i = 8; i < 15; i++) set(8, size - 15 + i, g(i));
        set(8, size - 8, true);
      };
      drawFormat(0);
      if (ver >= 7) {
        let rem = ver;
        for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
        const vb = (ver << 12) | rem;
        for (let i = 0; i < 18; i++) {
          const bit = ((vb >>> i) & 1) === 1;
          const a = size - 11 + (i % 3), b = Math.floor(i / 3);
          set(a, b, bit); set(b, a, bit);
        }
      }
      let bi = 0;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let vert = 0; vert < size; vert++) {
          for (let j = 0; j < 2; j++) {
            const x = right - j;
            const up = ((right + 1) & 2) === 0;
            const y = up ? size - 1 - vert : vert;
            if (!fn[y][x] && bi < final.length * 8) {
              mod[y][x] = ((final[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1;
              bi++;
            }
          }
        }
      }

      const maskFns = [
        (x, y) => (x + y) % 2 === 0,
        (x, y) => y % 2 === 0,
        (x) => x % 3 === 0,
        (x, y) => (x + y) % 3 === 0,
        (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
        (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
        (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
        (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
      ];
      const applyMask = (m) => {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && maskFns[m](x, y)) mod[y][x] = !mod[y][x];
      };
      const P1 = [true, false, true, true, true, false, true, false, false, false, false];
      const P2 = P1.slice().reverse();
      const penalty = () => {
        let p = 0, dark = 0;
        for (let pass = 0; pass < 2; pass++) {
          for (let a = 0; a < size; a++) {
            const line = [];
            for (let b = 0; b < size; b++) line.push(pass ? mod[b][a] : mod[a][b]);
            let run = 1;
            for (let b = 1; b < size; b++) {
              if (line[b] === line[b - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
            }
            for (let b = 0; b + 11 <= size; b++) {
              let m1 = true, m2 = true;
              for (let k = 0; k < 11; k++) { if (line[b + k] !== P1[k]) m1 = false; if (line[b + k] !== P2[k]) m2 = false; }
              if (m1) p += 40;
              if (m2) p += 40;
            }
          }
        }
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            if (mod[y][x]) dark++;
            if (x < size - 1 && y < size - 1) {
              const c = mod[y][x];
              if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
            }
          }
        }
        const total = size * size;
        p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
        return p;
      };

      let bestPen = Infinity, best = null, bestMask = 0;
      for (let m = 0; m < 8; m++) {
        applyMask(m);
        drawFormat(m);
        const pen = penalty();
        if (pen < bestPen) { bestPen = pen; bestMask = m; best = mod.map((r) => r.slice()); }
        applyMask(m); // undo
      }
      mod = best;
      return { size, modules: mod, version: ver, mask: bestMask };
    }

    function toSvg(text) {
      // Medium error correction for short links, low for long ones to keep modules large.
      let q = encode(text, 'M');
      if (q.version > 10) q = encode(text, 'L');
      const border = 4;
      const n = q.size + border * 2;
      let d = '';
      for (let y = 0; y < q.size; y++) {
        for (let x = 0; x < q.size; x++) if (q.modules[y][x]) d += 'M' + (x + border) + ' ' + (y + border) + 'h1v1h-1z';
      }
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" role="img" aria-label="QR code for the game link">' +
        '<rect width="' + n + '" height="' + n + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
    }


    /* ---------- QR reader (for the in-app scanner) ----------
     * Finds the three finder patterns in a camera frame, corrects perspective,
     * samples the grid, then reads format info, unmasks, de-interleaves and
     * repairs damaged bytes with Reed-Solomon error correction. */
    const MASKS = [
      (x, y) => (x + y) % 2 === 0,
      (x, y) => y % 2 === 0,
      (x) => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];

    const EXP = new Array(512);
    const LOG = new Array(256).fill(0);
    (function () {
      let x = 1;
      for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
      for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    })();
    const gMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
    const gDiv = (a, b) => (a ? EXP[(LOG[a] + 255 - LOG[b]) % 255] : 0);
    const gPow = (e) => EXP[((e % 255) + 255) % 255];
    const polyEval = (p, x) => { let y = 0; for (let i = p.length - 1; i >= 0; i--) y = gMul(y, x) ^ p[i]; return y; };

    /** Repairs a block (data + ecc bytes) in place. Returns false if it can't be fixed. */
    function rsCorrect(block, ecc) {
      const n = block.length;
      const S = new Array(ecc);
      let bad = false;
      for (let i = 0; i < ecc; i++) {
        const a = gPow(i);
        let s = 0;
        for (let k = 0; k < n; k++) s = gMul(s, a) ^ block[k];
        S[i] = s;
        if (s) bad = true;
      }
      if (!bad) return true;
      // Berlekamp–Massey: error locator polynomial C (low → high degree)
      let C = [1], B = [1], L = 0, m = 1, b = 1;
      for (let r = 0; r < ecc; r++) {
        let d = S[r];
        for (let i = 1; i <= L; i++) d ^= gMul(C[i] || 0, S[r - i]);
        if (d === 0) { m++; continue; }
        const coef = gDiv(d, b);
        const T = C.slice();
        while (C.length < B.length + m) C.push(0);
        for (let i = 0; i < B.length; i++) C[i + m] ^= gMul(coef, B[i]);
        if (2 * L <= r) { L = r + 1 - L; B = T; b = d; m = 1; } else m++;
      }
      while (C.length > 1 && C[C.length - 1] === 0) C.pop();
      if (C.length - 1 !== L || 2 * L > ecc) return false;
      const omega = new Array(ecc).fill(0);
      for (let i = 0; i < ecc; i++) for (let j = 0; j < C.length && i + j < ecc; j++) omega[i + j] ^= gMul(S[i], C[j]);
      const deriv = C.map((c, i) => (i % 2 === 1 ? c : 0)).slice(1);
      let fixed = 0;
      for (let k = 0; k < n; k++) {
        const p = n - 1 - k;
        const xInv = gPow(-p);
        if (polyEval(C, xInv) !== 0) continue;
        const den = polyEval(deriv, xInv);
        if (!den) return false;
        block[k] ^= gMul(gPow(p), gDiv(polyEval(omega, xInv), den));
        fixed++;
      }
      return fixed === L;
    }

    function functionMap(ver) {
      const size = ver * 4 + 17;
      const fn = Array.from({ length: size }, () => new Uint8Array(size));
      const mark = (x, y) => { if (x >= 0 && y >= 0 && x < size && y < size) fn[y][x] = 1; };
      for (let i = 0; i < size; i++) { mark(6, i); mark(i, 6); }
      [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([cx, cy]) => {
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) mark(cx + dx, cy + dy);
      });
      const ap = alignPositions(ver);
      const na = ap.length;
      for (let i = 0; i < na; i++) {
        for (let j = 0; j < na; j++) {
          if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(ap[i] + dx, ap[j] + dy);
        }
      }
      for (let i = 0; i <= 8; i++) { mark(8, i); mark(i, 8); }
      for (let i = 0; i < 8; i++) { mark(size - 1 - i, 8); mark(8, size - 1 - i); }
      if (ver >= 7) {
        for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), c = Math.floor(i / 3); mark(a, c); mark(c, a); }
      }
      return fn;
    }

    const bitCount = (v) => { let c = 0; while (v) { c += v & 1; v >>>= 1; } return c; };

    /** Decodes a grid of modules. get(x, y) returns true for dark. Returns the text or null. */
    function decodeMatrix(get, size) {
      const ver = (size - 17) / 4;
      if (!Number.isInteger(ver) || ver < 1 || ver > 40) return null;
      let f1 = 0, f2 = 0;
      const p1 = [];
      for (let i = 0; i <= 5; i++) p1.push([8, i]);
      p1.push([8, 7], [8, 8], [7, 8]);
      for (let i = 9; i < 15; i++) p1.push([14 - i, 8]);
      p1.forEach(([x, y], i) => { if (get(x, y)) f1 |= 1 << i; });
      for (let i = 0; i < 15; i++) {
        const [x, y] = i < 8 ? [size - 1 - i, 8] : [8, size - 15 + i];
        if (get(x, y)) f2 |= 1 << i;
      }
      let ecl = -1, mask = -1, bestD = 99;
      for (let e = 0; e < 4; e++) {
        for (let mk = 0; mk < 8; mk++) {
          const d = (FORMAT_ECL[e] << 3) | mk;
          let rem = d;
          for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
          const fb = ((d << 10) | rem) ^ 0x5412;
          const dist = Math.min(bitCount(fb ^ f1), bitCount(fb ^ f2));
          if (dist < bestD) { bestD = dist; ecl = e; mask = mk; }
        }
      }
      if (bestD > 3) return null;

      const fn = functionMap(ver);
      const total = Math.floor(rawModules(ver) / 8);
      const bytes = new Array(total).fill(0);
      let bi = 0;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let vert = 0; vert < size; vert++) {
          for (let j = 0; j < 2; j++) {
            const x = right - j;
            const y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
            if (!fn[y][x] && bi < total * 8) {
              let bit = !!get(x, y);
              if (MASKS[mask](x, y)) bit = !bit;
              if (bit) bytes[bi >> 3] |= 0x80 >> (bi & 7);
              bi++;
            }
          }
        }
      }

      const nb = ECC_BLOCKS[ecl][ver];
      const eccLen = ECC_CODEWORDS[ecl][ver];
      const numShort = nb - (total % nb);
      const shortLen = Math.floor(total / nb);
      const blocks = Array.from({ length: nb }, () => []);
      let k = 0;
      for (let i = 0; i <= shortLen; i++) {
        for (let j = 0; j < nb; j++) {
          if (i === shortLen - eccLen && j < numShort) continue;
          blocks[j].push(bytes[k++]);
        }
      }
      const data = [];
      for (const blk of blocks) {
        if (!rsCorrect(blk, eccLen)) return null;
        for (let i = 0; i < blk.length - eccLen; i++) data.push(blk[i]);
      }

      // Parse segments
      let pos = 0;
      const read = (n) => {
        let v = 0;
        for (let i = 0; i < n; i++) { v = (v << 1) | ((data[pos >> 3] >> (7 - (pos & 7))) & 1); pos++; }
        return v;
      };
      const out = [];
      const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
      const cc = (a, b, c) => (ver <= 9 ? a : ver <= 26 ? b : c);
      while (pos + 4 <= data.length * 8) {
        const mode = read(4);
        if (mode === 0) break;
        if (mode === 4) {
          const n = read(cc(8, 16, 16));
          if (pos + n * 8 > data.length * 8) return null;
          for (let i = 0; i < n; i++) out.push(read(8));
        } else if (mode === 2) {
          let n = read(cc(9, 11, 13));
          while (n >= 2) { const v = read(11); out.push(ALNUM.charCodeAt((v / 45) | 0), ALNUM.charCodeAt(v % 45)); n -= 2; }
          if (n === 1) out.push(ALNUM.charCodeAt(read(6)));
        } else if (mode === 1) {
          let n = read(cc(10, 12, 14));
          while (n >= 3) { String(read(10)).padStart(3, '0').split('').forEach((ch) => out.push(ch.charCodeAt(0))); n -= 3; }
          if (n === 2) String(read(7)).padStart(2, '0').split('').forEach((ch) => out.push(ch.charCodeAt(0)));
          if (n === 1) out.push(48 + read(4));
        } else return null;
      }
      try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(out)); } catch (e) { return null; }
    }

    /** Maps 4 source points to 4 destination points. Returns (x, y) => [x', y']. */
    function homography(src, dst) {
      const A = [], bv = [];
      for (let i = 0; i < 4; i++) {
        const [u, v] = src[i], [x, y] = dst[i];
        A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); bv.push(x);
        A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); bv.push(y);
      }
      for (let c = 0; c < 8; c++) {
        let p = c;
        for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
        if (Math.abs(A[p][c]) < 1e-12) return null;
        [A[c], A[p]] = [A[p], A[c]]; [bv[c], bv[p]] = [bv[p], bv[c]];
        for (let r = 0; r < 8; r++) {
          if (r === c) continue;
          const f = A[r][c] / A[c][c];
          if (!f) continue;
          for (let k2 = c; k2 < 8; k2++) A[r][k2] -= f * A[c][k2];
          bv[r] -= f * bv[c];
        }
      }
      const h = bv.map((v, i) => v / A[i][i]);
      return (u, v) => {
        const w = h[6] * u + h[7] * v + 1;
        return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w];
      };
    }

    function binarize(gray, w, h) {
      const W = w + 1;
      const integ = new Uint32Array(W * (h + 1));
      for (let y = 0; y < h; y++) {
        let row = 0;
        for (let x = 0; x < w; x++) {
          row += gray[y * w + x];
          integ[(y + 1) * W + x + 1] = integ[y * W + x + 1] + row;
        }
      }
      const r = Math.max(8, Math.round(Math.min(w, h) / 14));
      const bin = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
        for (let x = 0; x < w; x++) {
          const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
          const cnt = (x1 - x0) * (y1 - y0);
          const sum = integ[y1 * W + x1] - integ[y0 * W + x1] - integ[y1 * W + x0] + integ[y0 * W + x0];
          bin[y * w + x] = (gray[y * w + x] + 4) * cnt < sum ? 1 : 0;
        }
      }
      return bin;
    }

    function ratioOK(c, tol) {
      const total = c[0] + c[1] + c[2] + c[3] + c[4];
      if (total < 7) return false;
      const m = total / 7, v = m * (tol || 0.6);
      return Math.abs(m - c[0]) < v && Math.abs(m - c[1]) < v && Math.abs(3 * m - c[2]) < 3 * v &&
        Math.abs(m - c[3]) < v && Math.abs(m - c[4]) < v;
    }

    function crossCheck(bin, w, h, cx, cy, dx, dy, tol) {
      const at = (i) => {
        const x = cx + i * dx, y = cy + i * dy;
        return x < 0 || y < 0 || x >= w || y >= h ? -1 : bin[y * w + x];
      };
      if (at(0) !== 1) return null;
      const c = [0, 0, 0, 0, 0];
      let i = 0;
      while (at(-i) === 1) { c[2]++; i++; }
      const back2 = c[2];
      while (at(-i) === 0) { c[1]++; i++; }
      if (at(-i) === -1) return null;
      while (at(-i) === 1) { c[0]++; i++; }
      i = 1;
      while (at(i) === 1) { c[2]++; i++; }
      const fwd2 = c[2] - back2;
      while (at(i) === 0) { c[3]++; i++; }
      if (at(i) === -1) return null;
      while (at(i) === 1) { c[4]++; i++; }
      if (!ratioOK(c, tol)) return null;
      return { offset: (fwd2 - (back2 - 1)) / 2, total: c[0] + c[1] + c[2] + c[3] + c[4] };
    }

    function findFinders(bin, w, h) {
      const found = [];
      const consider = (sc, y, xEnd) => {
        const total = sc[0] + sc[1] + sc[2] + sc[3] + sc[4];
        let cx = Math.round(xEnd - sc[4] - sc[3] - sc[2] / 2);
        const v = crossCheck(bin, w, h, cx, y, 0, 1);
        if (!v || Math.abs(v.total - total) > 0.7 * total) return false;
        const cy = Math.round(y + v.offset);
        const hz = crossCheck(bin, w, h, cx, cy, 1, 0);
        if (!hz) return false;
        cx = Math.round(cx + hz.offset);
        if (!crossCheck(bin, w, h, cx, cy, 1, 1, 0.8)) return false;
        const ms = (hz.total + v.total) / 14;
        for (const f of found) {
          if (Math.abs(f.x - cx) <= ms * 2 && Math.abs(f.y - cy) <= ms * 2 && Math.abs(f.ms - ms) <= Math.max(1.5, f.ms * 0.5)) {
            f.x = (f.x * f.count + cx) / (f.count + 1);
            f.y = (f.y * f.count + cy) / (f.count + 1);
            f.ms = (f.ms * f.count + ms) / (f.count + 1);
            f.count++;
            return true;
          }
        }
        found.push({ x: cx, y: cy, ms, count: 1 });
        return true;
      };
      for (let y = 0; y < h; y++) {
        let sc = [0, 0, 0, 0, 0], st = 0;
        for (let x = 0; x <= w; x++) {
          const dark = x < w && bin[y * w + x] === 1;
          if (dark) {
            if (st & 1) st++;
            sc[st]++;
          } else if (st & 1) {
            sc[st]++;
          } else if (st === 4) {
            if (ratioOK(sc) && consider(sc, y, x)) { sc = [0, 0, 0, 0, 0]; st = 0; } else { sc = [sc[2], sc[3], sc[4], 1, 0]; st = 3; }
          } else {
            st++;
            sc[st]++;
          }
        }
      }
      return found;
    }

    function orderedTriples(cands) {
      const pool = cands.slice().sort((a, b) => b.count - a.count).slice(0, 12);
      const out = [];
      const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
      for (let i = 0; i < pool.length; i++) {
        for (let j = i + 1; j < pool.length; j++) {
          for (let k = j + 1; k < pool.length; k++) {
            const t = [pool[i], pool[j], pool[k]];
            const ms = t.map((p) => p.ms);
            if (Math.max(...ms) / Math.min(...ms) > 1.7) continue;
            // The corner opposite the longest side is top-left.
            const sides = [[d(t[1], t[2]), 0], [d(t[0], t[2]), 1], [d(t[0], t[1]), 2]].sort((a, b) => b[0] - a[0]);
            const [hyp, a, b] = sides.map((s) => s[0]);
            if (a < 10 * Math.min(...ms)) continue;
            const err1 = Math.abs(a - b) / Math.max(a, b);
            const err2 = Math.abs(hyp - Math.hypot(a, b)) / hyp;
            if (err1 > 0.35 || err2 > 0.2) continue;
            const tl = t[sides[0][1]];
            let [p, q] = t.filter((x) => x !== tl);
            if ((p.x - tl.x) * (q.y - tl.y) - (p.y - tl.y) * (q.x - tl.x) < 0) [p, q] = [q, p];
            out.push({ tl, tr: p, bl: q, score: err1 + err2 - Math.min(tl.count, p.count, q.count) * 0.01 });
          }
        }
      }
      return out.sort((x, y) => x.score - y.score).slice(0, 4);
    }

    function readGrid(bin, w, h, map, size) {
      const grid = Array.from({ length: size }, () => new Uint8Array(size));
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const [px, py] = map(x + 0.5, y + 0.5);
          const ix = Math.floor(px), iy = Math.floor(py);
          if (ix < 0 || iy < 0 || ix >= w || iy >= h) return null;
          grid[y][x] = bin[iy * w + ix];
        }
      }
      return grid;
    }

    /** Looks for the bottom-right alignment pattern, widening the search like standard decoders. */
    function findAlignments(bin, w, h, tl, tr, bl, size, ms0) {
      const span = size - 7;
      const U = [(tr.x - tl.x) / span, (tr.y - tl.y) / span];
      const V = [(bl.x - tl.x) / span, (bl.y - tl.y) / span];
      const f = (size - 10) / span;
      const ex = tl.x + (tr.x - tl.x + bl.x - tl.x) * f;
      const ey = tl.y + (tr.y - tl.y + bl.y - tl.y) * f;
      // Rotation- and tilt-tolerant test: dark centre, light ring at ~1 module, dark ring at ~2 modules.
      const DIRS = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);
      const dark = (x, y) => {
        const px = Math.floor(x), py = Math.floor(y);
        return px < 0 || py < 0 || px >= w || py >= h ? -1 : bin[py * w + px];
      };
      const scales = [0.9, 1, 1.15, 1.3].map((k) => k * ms0);
      const scoreAt = (cx, cy) => {
        if (dark(cx, cy) !== 1) return 0;
        let best = 0;
        for (const sc of scales) {
          let score = 1;
          for (const [dx, dy] of DIRS) {
            if (dark(cx + dx * sc, cy + dy * sc) === 0) score++;
            if (dark(cx + dx * sc * 1.95, cy + dy * sc * 1.95) === 1) score++;
          }
          if (score > best) best = score;
        }
        return best;
      };
      const found = [];
      let prev = -1;
      for (const radius of [4, 8, 14, 20]) {
        for (let a = -radius; a <= radius; a += 0.35) {
          for (let b = -radius; b <= radius; b += 0.35) {
            if (Math.max(Math.abs(a), Math.abs(b)) <= prev) continue;
            const cx = ex + a * U[0] + b * V[0], cy = ey + a * U[1] + b * V[1];
            const sc = scoreAt(cx, cy);
            if (sc >= 23) {
              // Snap to the centroid of the dark centre square.
              let sx = 0, sy = 0, n = 0;
              const rr = ms0 * 0.6;
              for (let yy = Math.floor(cy - rr); yy <= cy + rr; yy++) {
                for (let xx = Math.floor(cx - rr); xx <= cx + rr; xx++) {
                  if (dark(xx + 0.5, yy + 0.5) === 1 && Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy) <= rr) { sx += xx; sy += yy; n++; }
                }
              }
              found.push({ x: n ? sx / n : cx, y: n ? sy / n : cy, sc, d: Math.hypot(a, b) });
            }
          }
        }
        prev = radius;
        if (found.some((c) => c.sc === 25)) break;
      }
      // Merge neighbours (one real pattern scores at several nearby offsets) and keep the best few.
      found.sort((p, q) => q.sc - p.sc || p.d - q.d);
      const picks = [];
      for (const c of found) {
        if (picks.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 2 * Math.hypot(U[0], U[1]))) continue;
        picks.push(c);
        if (picks.length === 3) break;
      }
      return picks.map((c) => [c.x, c.y]);
    }

    /** Distance from a finder centre to the outer edge of its dark ring, walking toward (tx, ty). = 3.5 modules. */
    function edgeDistance(bin, w, h, fx, fy, tx, ty) {
      const len = Math.hypot(tx - fx, ty - fy);
      if (!len) return null;
      const ux = (tx - fx) / len, uy = (ty - fy) / len;
      let state = 0; // 0 dark core, 1 light ring, 2 dark ring
      for (let t = 0; t < len; t += 0.5) {
        const x = Math.floor(fx + ux * t), y = Math.floor(fy + uy * t);
        if (x < 0 || y < 0 || x >= w || y >= h) return null;
        const d = bin[y * w + x] === 1;
        if (state === 0 && !d) state = 1;
        else if (state === 1 && d) state = 2;
        else if (state === 2 && !d) return t;
      }
      return null;
    }

    /** Module size measured along the line between two finder centres (works at any angle). */
    function lineModuleSize(bin, w, h, a, b) {
      const parts = [
        edgeDistance(bin, w, h, a.x + 0.5, a.y + 0.5, b.x + 0.5, b.y + 0.5),
        edgeDistance(bin, w, h, a.x + 0.5, a.y + 0.5, 2 * a.x - b.x + 0.5, 2 * a.y - b.y + 0.5),
        edgeDistance(bin, w, h, b.x + 0.5, b.y + 0.5, a.x + 0.5, a.y + 0.5),
        edgeDistance(bin, w, h, b.x + 0.5, b.y + 0.5, 2 * b.x - a.x + 0.5, 2 * b.y - a.y + 0.5),
      ].filter((v) => v != null);
      if (!parts.length) return null;
      return parts.reduce((s, v) => s + v, 0) / parts.length / 3.5;
    }

    /** Decodes a QR code from RGBA pixels (e.g. a canvas ImageData). Returns text or null. */
    function decodeImage(rgba, w, h) {
      const gray = new Uint8Array(w * h);
      for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
      const bin = binarize(gray, w, h);
      const cands = findFinders(bin, w, h);
      if (cands.length < 3) return null;
      for (const { tl, tr, bl } of orderedTriples(cands)) {
        const msA = lineModuleSize(bin, w, h, tl, tr) || (tl.ms + tr.ms) / 2;
        const msB = lineModuleSize(bin, w, h, tl, bl) || (tl.ms + bl.ms) / 2;
        const est = (Math.hypot(tr.x - tl.x, tr.y - tl.y) / msA + Math.hypot(bl.x - tl.x, bl.y - tl.y) / msB) / 2 + 7;
        const base = Math.round((est - 17) / 4) * 4 + 17;
        for (const size of [base, base + 4, base - 4, base + 8, base - 8]) {
          if (size < 21 || size > 177) continue;
          const src = [[3.5, 3.5], [size - 3.5, 3.5], [3.5, size - 3.5]];
          const dst = [[tl.x + 0.5, tl.y + 0.5], [tr.x + 0.5, tr.y + 0.5], [bl.x + 0.5, bl.y + 0.5]];
          const fourth = [];
          if (size > 21) {
            findAlignments(bin, w, h, tl, tr, bl, size, (msA + msB) / 2).forEach((al) => fourth.push([[size - 6.5, size - 6.5], [al[0] + 0.5, al[1] + 0.5]]));
          }
          fourth.push([[size - 3.5, size - 3.5], [tr.x + bl.x - tl.x + 0.5, tr.y + bl.y - tl.y + 0.5]]);
          for (const [s4, d4] of fourth) {
            const map = homography(src.concat([s4]), dst.concat([d4]));
            if (!map) continue;
            const grid = readGrid(bin, w, h, map, size);
            if (!grid) continue;
            const text = decodeMatrix((x, y) => grid[y][x] === 1, size);
            if (text != null) return text;
          }
        }
      }
      return null;
    }

    return { encode, toSvg, decodeImage, decodeMatrix, homography };
  })();

  const Core = {
    APP_VERSION, SCHEMA_VERSION, STORAGE_KEY, TOTAL, MILESTONES,
    PLATES, PLATE_BY_ABBR, SORTED_PLATES,
    norm, editDistance, resolveInput, searchPlates,
    defaultState, sanitizeGame, sanitizeState, migrateState, loadState, saveState,
    foundCount, markFound, markNotFound, applyReset, applyRestore, mergeGames, applyImport,
    encodeGame, decodeGame, parseGameLink, parseBackupText, makeBackup,
    liveBody, liveBodies, stampLiveChanges, buildLiveMsg, mergeLive, LiveCrypto, parseLiveParam,
    encodeTrackChunk, decodeTrackChunk, trackDigest, trackHoursToSend, mergeTrackPoints, cleanTrack,
    computeStats, formatFoundTime, formatDuration,
    newId, sanitizeLoc, sanitizePlace, withAnchors, sanitizeInfo, fillFindInfo, archiveFind, movePin, resetPin, timeAtSpot, renumberFinds, setFindLocation, basePoints, routePoints, findGaps, withFills, decodePolyline, simplifyLine, makeFill, allGames, gameById, newGame, switchGame, deleteGame, renameGame, finishGame, resumeGame,
    addGames, addTrackPoint, distanceKm, analyzeTrip, buildTimeline, parseBackup, describeFinds, computeRecap, routeDistanceKm, formatDistance, formatHourRange, Geo,
    qrEncode: QR.encode, qrSvg: QR.toSvg, qrDecodeImage: QR.decodeImage, qrDecodeMatrix: QR.decodeMatrix, qrHomography: QR.homography,
  };
  root.PlateCore = Core;

  if (typeof document === 'undefined' || root.PLATE_TEST_MODE) return;

  /* =====================================================================
   * 2. UI
   * ===================================================================== */

  const $ = (id) => document.getElementById(id);
  const docEl = document.documentElement;
  const reduceMotion = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const EASE = 'cubic-bezier(.2,.8,.2,1)';

  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V12M12 20V5M19 20v-9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    qr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 14h2v2h-2zM18 14h2v2h-2zM16 16h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z" fill="currentColor"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M7 11H5v10h14V11h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    export: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    import: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5L12 5l8 6.5V20h-5v-5H9v5H4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>',
    restore: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 108-8 8 8 0 00-5.7 2.3L4 8.6M4 4v4.6h4.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor"/></svg>',
    scan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5V6a2 2 0 012-2h2.5M15.5 4H18a2 2 0 012 2v2.5M20 15.5V18a2 2 0 01-2 2h-2.5M8.5 20H6a2 2 0 01-2-2v-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 8h3v3H8zM13 13h3v3h-3zM13 8h3v3h-3zM8 13h3v3H8z" fill="currentColor"/></svg>',
    map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 4.5v13M15 6.5v13" stroke="currentColor" stroke-width="2"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    chevronLeft: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    satellite: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M3 12.5l9 5 9-5M3 16.5l9 5 9-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    cube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l8 4.4v9.6l-8 4.4-8-4.4V7.2z M4 7.2l8 4.4 8-4.4 M12 11.6v9.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4v1.5A3.5 3.5 0 007.5 11M17 6h3v1.5a3.5 3.5 0 01-3.5 3.5M12 14v3M8 20h8M9.5 17h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4M5 4h12l-2.5 4L17 12H5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    games: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="4" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="13" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    car: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16.5V12l1.8-4.6A2 2 0 018.7 6h6.6a2 2 0 011.9 1.4L19 12v4.5M5 16.5h14M5 16.5V19h3v-2.5M19 16.5V19h-3v-2.5M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="8" cy="14.2" r="1.1" fill="currentColor"/><circle cx="16" cy="14.2" r="1.1" fill="currentColor"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A7.5 7.5 0 019.5 4.5a7.5 7.5 0 1010 10z" fill="currentColor"/></svg>',
    cup: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h11v5a5 5 0 01-5 5h-1a5 5 0 01-5-5zM16 10h1.5a2.5 2.5 0 010 5H16M8 3.5c0 1.5 1.5 1.5 1.5 3M12 3.5c0 1.5 1.5 1.5 1.5 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2.3" fill="currentColor"/></svg>',
    live: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  };

  /* ---------- State + persistence ---------- */

  const storage = (() => { try { return root.localStorage; } catch (e) { return null; } })();
  const loaded = loadState(storage);
  let state = loaded.state;
  let saveWarned = false;
  let persistStatus = 'unknown';
  let query = '';

  function commit(opts) {
    try { fillFindInfo(state.game); } catch (e) { /* never block a save */ }
    try { Live.beforeSave(); } catch (e) { /* set up later in the file */ }
    if (!saveState(storage, state) && !saveWarned) {
      saveWarned = true;
      toast({ text: "Couldn't save on this device. Check that Private Browsing is off.", duration: 6000 });
    }
    render(opts || {});
    Sheet.refresh();
    try { Tabs.refresh(); } catch (e) { /* set up later in the file */ }
    try { Awake.sync(); } catch (e) { /* set up later in the file */ }
    try { Wrapped.maybeAuto(); } catch (e) { /* set up later in the file */ }
    try { TripAlerts.soon(); } catch (e) { /* set up later in the file */ }
  }

  function requestPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persisted().then((p) => (p ? true : navigator.storage.persist()))
          .then((granted) => { persistStatus = granted ? 'granted' : 'denied'; })
          .catch(() => {});
      }
    } catch (e) { /* ignore */ }
  }

  /* ---------- Toasts ---------- */

  const toastBox = $('toasts');
  let undoToast = null;

  function toast(opts) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = (opts.badge ? badge(opts.badge) : opts.icon ? '<span class="toast-icon ' + opts.icon + '">' + ICON[opts.icon] + '</span>' : '') +
      '<span class="toast-text"></span>' +
      (opts.action ? '<button type="button" class="toast-action"></button>' : '');
    el.querySelector('.toast-text').textContent = opts.text;
    let timer = null;
    const handle = {
      dismiss() {
        clearTimeout(timer);
        if (!el.isConnected) return;
        el.classList.remove('show');
        setTimeout(() => el.remove(), reduceMotion() ? 0 : 260);
        if (undoToast === handle) undoToast = null;
      },
    };
    if (opts.action) {
      const btn = el.querySelector('.toast-action');
      btn.textContent = opts.action.label;
      // Keep the keyboard open when tapping Undo.
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => { handle.dismiss(); opts.action.fn(); });
      if (opts.action.undo) {
        if (undoToast) undoToast.dismiss();
        undoToast = handle;
      }
    }
    toastBox.appendChild(el);
    while (toastBox.children.length > 3) toastBox.firstElementChild.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    if (opts.duration !== Infinity) timer = setTimeout(handle.dismiss, opts.duration || 3000);
    return handle;
  }

  /* ---------- Alerts (iOS-style, promise based) ---------- */

  const alertLayer = $('alertLayer');
  let alertChain = Promise.resolve();

  function showAlert(opts) {
    const p = alertChain.then(() => openAlert(opts));
    alertChain = p.catch(() => {});
    return p;
  }

  function openAlert({ title, message, buttons, input }) {
    return new Promise((resolve) => {
      const vertical = buttons.length > 2 || buttons.some((b) => b.label.length > 12);
      // iOS puts Cancel on the left in a pair, and at the bottom in a stack.
      const order = buttons.map((b, i) => i);
      const cancelIdx = buttons.findIndex((b) => b.style === 'cancel');
      if (cancelIdx >= 0) {
        order.splice(order.indexOf(cancelIdx), 1);
        if (vertical) order.push(cancelIdx); else order.unshift(cancelIdx);
      }
      alertLayer.innerHTML =
        '<div class="alert-backdrop"></div>' +
        '<div class="alert" role="alertdialog" aria-modal="true" aria-labelledby="alertTitle"' + (message ? ' aria-describedby="alertMsg"' : '') + '>' +
          '<div class="alert-body">' +
            '<h2 id="alertTitle"></h2>' +
            (message ? '<p id="alertMsg"></p>' : '') +
            (input ? '<input class="alert-input" type="text" autocomplete="off" autocorrect="off" spellcheck="false">' : '') +
          '</div>' +
          '<div class="alert-buttons ' + (vertical ? 'vertical' : 'horizontal') + '">' +
            order.map((i) => '<button type="button" class="alert-btn ' + (buttons[i].style || 'default') + '" data-i="' + i + '"></button>').join('') +
          '</div>' +
        '</div>';
      alertLayer.querySelector('#alertTitle').textContent = title;
      if (message) alertLayer.querySelector('#alertMsg').textContent = message;
      alertLayer.querySelectorAll('.alert-btn').forEach((b) => { b.textContent = buttons[+b.dataset.i].label; });
      const inputEl = alertLayer.querySelector('.alert-input');
      if (inputEl) {
        inputEl.value = input.value || '';
        inputEl.placeholder = input.placeholder || '';
        inputEl.maxLength = input.maxLength || 2000;
        inputEl.setAttribute('autocapitalize', input.autocapitalize || 'sentences');
        inputEl.setAttribute('enterkeyhint', 'done');
      }
      const prevFocus = document.activeElement;
      alertLayer.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => alertLayer.classList.add('open')));
      if (inputEl) { inputEl.focus(); inputEl.select(); } else {
        const pref = alertLayer.querySelector('.alert-btn.cancel') || alertLayer.querySelector('.alert-btn');
        pref.focus({ preventScroll: true });
      }

      let done = false;
      const finish = (btn) => {
        if (done) return;
        done = true;
        // Some things (like the notification prompt) only work when started inside the tap itself.
        if (btn && btn.tap) { try { btn.tap(); } catch (e) { /* ignore */ } }
        document.removeEventListener('keydown', onKey, true);
        const text = inputEl ? inputEl.value : '';
        if (inputEl) inputEl.blur();
        alertLayer.classList.remove('open');
        setTimeout(() => {
          alertLayer.hidden = true;
          alertLayer.innerHTML = '';
          if (prevFocus && prevFocus.focus && prevFocus !== document.body && prevFocus.isConnected && prevFocus.id !== 'quickInput') {
            prevFocus.focus({ preventScroll: true });
          }
          resolve({ value: btn ? btn.value : undefined, text });
        }, reduceMotion() ? 0 : 170);
      };
      const cancelBtn = buttons.find((b) => b.style === 'cancel');
      const mainBtn = buttons.find((b) => b.style !== 'cancel');
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); finish(cancelBtn || null); }
        if (e.key === 'Enter' && inputEl && document.activeElement === inputEl) { e.preventDefault(); finish(mainBtn); }
      }
      document.addEventListener('keydown', onKey, true);
      alertLayer.querySelectorAll('.alert-btn').forEach((b) => b.addEventListener('click', () => finish(buttons[+b.dataset.i])));
    });
  }

  /* ---------- Sheet (menu drawer with push navigation) ---------- */

  const Sheet = (function () {
    const layer = $('sheetLayer');
    const sheet = layer.querySelector('.sheet');
    const pagesEl = layer.querySelector('.sheet-pages');
    const titleEl = layer.querySelector('.sheet-title');
    const backBtn = layer.querySelector('.sheet-back');
    const backLabel = backBtn.querySelector('span');
    const doneBtn = layer.querySelector('.sheet-done');
    let stack = [];
    let lastFocus = null;
    let closeTimer = null;

    function renderPage(entry) {
      entry.el.innerHTML = entry.page.render();
      if (entry.page.mounted) entry.page.mounted(entry.el);
    }
    function makeEntry(page) {
      const el = document.createElement('div');
      el.className = 'sheet-page';
      const entry = { page, el };
      renderPage(entry);
      return entry;
    }
    function updateNav() {
      const top = stack[stack.length - 1];
      titleEl.textContent = top ? top.page.title : '';
      backBtn.hidden = stack.length < 2;
      if (stack.length >= 2) backLabel.textContent = stack[stack.length - 2].page.title;
    }
    function open(page) {
      clearTimeout(closeTimer);
      layer.classList.toggle('over-map', docEl.classList.contains('map-open'));
      pagesEl.innerHTML = '';
      stack = [makeEntry(page)];
      pagesEl.appendChild(stack[0].el);
      updateNav();
      if (layer.hidden) lastFocus = document.activeElement;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      layer.hidden = false;
      sheet.style.transform = '';
      docEl.classList.add('modal-open');
      requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('open')));
      setTimeout(() => doneBtn.focus({ preventScroll: true }), 50);
    }
    function close() {
      if (layer.hidden) return;
      layer.classList.remove('open');
      sheet.style.transform = '';
      docEl.classList.remove('modal-open');
      closeTimer = setTimeout(() => {
        layer.hidden = true;
        pagesEl.innerHTML = '';
        stack = [];
        layer.classList.remove('over-map');
        if (lastFocus && lastFocus.focus && lastFocus.isConnected && lastFocus.closest('.tab-view, .tabbar')) lastFocus.focus({ preventScroll: true });
      }, reduceMotion() ? 0 : 320);
    }
    function slide(el, from, to) {
      if (reduceMotion()) return Promise.resolve();
      return el.animate([{ transform: from }, { transform: to }], { duration: 320, easing: EASE }).finished.catch(() => {});
    }
    function push(page) {
      if (layer.hidden || !stack.length) { open(page); return; }
      const prev = stack[stack.length - 1];
      const entry = makeEntry(page);
      stack.push(entry);
      pagesEl.appendChild(entry.el);
      updateNav();
      slide(entry.el, 'translateX(100%)', 'translateX(0)');
      slide(prev.el, 'translateX(0)', 'translateX(-30%)').then(() => { if (stack.includes(entry)) prev.el.hidden = true; });
    }
    function pop() {
      if (stack.length < 2) return;
      const top = stack.pop();
      const prev = stack[stack.length - 1];
      prev.el.hidden = false;
      renderPage(prev);
      updateNav();
      slide(prev.el, 'translateX(-30%)', 'translateX(0)');
      slide(top.el, 'translateX(0)', 'translateX(100%)').then(() => top.el.remove());
    }
    function refresh() {
      const top = stack[stack.length - 1];
      if (!top || top.page.static) return;
      // Never redraw under someone who's typing (a live update can arrive at any moment).
      const ae = document.activeElement;
      if (ae && top.el.contains(ae) && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) return;
      const y = top.el.scrollTop;
      renderPage(top);
      top.el.scrollTop = y;
      updateNav();
    }

    doneBtn.addEventListener('click', close);
    backBtn.addEventListener('click', pop);
    layer.querySelector('.sheet-backdrop').addEventListener('click', close);
    pagesEl.addEventListener('click', (e) => {
      const t = e.target.closest('[data-action]');
      const top = stack[stack.length - 1];
      if (!t || !top) return;
      const fn = top.page.actions && top.page.actions[t.dataset.action];
      if (fn) fn(t, e);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !layer.hidden && alertLayer.hidden) close();
    });

    // Swipe down on the grabber/nav bar to dismiss, like a native sheet.
    const handle = layer.querySelector('.sheet-head');
    let drag = null;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { y: e.clientY, t: performance.now(), dy: 0, moved: false, id: e.pointerId };
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dy = Math.max(0, e.clientY - drag.y);
      if (drag.dy > 6 && !drag.moved) { drag.moved = true; handle.setPointerCapture(e.pointerId); sheet.classList.add('dragging'); }
      if (drag.moved) sheet.style.transform = 'translateY(' + drag.dy + 'px)';
    });
    const endDrag = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      sheet.classList.remove('dragging');
      if (!d.moved) return;
      const v = d.dy / Math.max(1, performance.now() - d.t);
      if (d.dy > 120 || v > 0.6) close(); else sheet.style.transform = '';
      // Swallow the click that follows a drag.
      const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      handle.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => handle.removeEventListener('click', swallow, true), 300);
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);

    return { open, close, push, pop, refresh, isOpen: () => !layer.hidden };
  })();

  /* ---------- Plate grid ---------- */

  const lookingList = $('lookingList');
  const foundList = $('foundList');
  const rowEls = new Map();
  const dayEls = new Map();

  function rowFor(p) {
    let li = rowEls.get(p.abbr);
    if (!li) {
      li = document.createElement('li');
      li.className = 'row-item';
      li.dataset.abbr = p.abbr;
      li.dataset.region = regionOf(p.abbr);
      li.innerHTML =
        '<button type="button" class="row">' +
          '<span class="tile-abbr">' + p.abbr + '</span>' +
          (p.country !== 'US' ? '<span class="tag">' + esc(p.country) + '</span>' : '') +
          '<span class="check" aria-hidden="true">' + ICON.check + '</span>' +
          '<span class="tile-foot"><span class="row-sub"></span><span class="row-name">' + esc(p.name) + '</span></span>' +
        '</button>' +
        '<button type="button" class="row-info" aria-label="Details for ' + esc(p.name) + '">' + ICON.info + '</button>';
      rowEls.set(p.abbr, li);
    }
    return li;
  }

  function updateRow(li, p, ts, now) {
    const found = !!ts;
    li.classList.toggle('found', found);
    const btn = li.firstElementChild;
    btn.setAttribute('aria-pressed', String(found));
    const loc = found && state.game.locs[p.abbr];
    const when = found ? formatFoundTime(ts, now) : '';
    const yday = found && sameDay(ts, now - 864e5);
    btn.setAttribute('aria-label', p.name + ', ' + p.abbr + (found ? ', found ' + when + (loc ? ' · ' + placeLabel(loc, true) : '') + '. Tap to move it back to To Find.' : ', not found yet. Tap to mark found.'));
    const sub = li.querySelector('.row-sub');
    // The day is already in the section heading when grouped by day, so show just the time there.
    const short = !found ? '' : state.settings.foundSort === 'recent' || sameDay(ts, now) ? formatTime(ts) : yday ? 'Yesterday' : when;
    if (sub.textContent !== short) sub.textContent = short;
    sub.hidden = !found;
    li.querySelector('.row-info').hidden = !found;
  }

  function dayHeader(key, label, count) {
    let li = dayEls.get(key);
    if (!li) {
      li = document.createElement('li');
      li.className = 'grid-day flip';
      li.setAttribute('role', 'presentation');
      li.dataset.day = key;
      dayEls.set(key, li);
    }
    li.innerHTML = esc(label) + '<span>' + count + '</span>';
    return li;
  }
  function dayLabel(ts, now) {
    if (sameDay(ts, now)) return 'Today';
    if (sameDay(ts, now - 864e5)) return 'Yesterday';
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  }

  function measure() {
    const m = new Map();
    rowEls.forEach((li) => { if (li.isConnected && li.offsetParent) m.set(li, li.getBoundingClientRect()); });
    document.querySelectorAll('.flip').forEach((el) => { if (el.offsetParent) m.set(el, el.getBoundingClientRect()); });
    return m;
  }

  function playFlip(first, movedAbbr) {
    if (!first || reduceMotion()) return;
    const els = new Set([...rowEls.values()].filter((li) => li.isConnected && li.offsetParent));
    document.querySelectorAll('.flip').forEach((el) => { if (el.offsetParent) els.add(el); });
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      const isMoved = el.dataset && el.dataset.abbr === movedAbbr;
      if (!first.has(el)) {
        el.animate([{ opacity: 0, transform: 'scale(0.85)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
        return;
      }
      const f = first.get(el);
      const dx = f.left - r.left, dy = f.top - r.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        if (isMoved && el.classList.contains('found')) {
          el.classList.add('just-found');
          setTimeout(() => el.classList.remove('just-found'), 600);
          el.firstElementChild.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 380, easing: EASE });
        }
        return;
      }
      if (isMoved) el.classList.add('flying');
      el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: isMoved ? 420 : 320, easing: EASE })
        .finished.then(() => el.classList.remove('flying'), () => el.classList.remove('flying'));
    });
  }

  /** A copy of a tile that pops and fades where the tile was, for tiles that leave the current view. */
  function ghostTile(li, found) {
    if (!li || !li.offsetParent || reduceMotion()) return;
    const r = li.getBoundingClientRect();
    const g = li.cloneNode(true);
    g.classList.add('tile-ghost');
    g.classList.toggle('found', found);
    g.style.left = r.left + 'px'; g.style.top = r.top + 'px'; g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    document.body.appendChild(g);
    g.animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(1.08)', opacity: 1, offset: 0.35 },
      { transform: 'scale(0.6) translateY(30px)', opacity: 0 },
    ], { duration: 520, easing: EASE }).finished.then(() => g.remove(), () => g.remove());
  }

  const view = () => state.ui.view || 'todo';

  function render(opts) {
    opts = opts || {};
    const first = opts.animate ? measure() : null;
    const now = Date.now();
    const found = state.game.found;
    const filter = query ? new Set(searchPlates(query).map((r) => r.abbr)) : null;
    const filtering = !!filter;
    const v = view();

    const looking = [], foundRows = [], all = [];
    for (const p of SORTED_PLATES) {
      const li = rowFor(p);
      updateRow(li, p, found[p.abbr], now);
      if (filter && !filter.has(p.abbr)) { if (li.isConnected) li.remove(); continue; }
      all.push(li);
      (found[p.abbr] ? foundRows : looking).push(li);
    }
    const byDay = state.settings.foundSort === 'recent';
    if (byDay) foundRows.sort((a, b) => found[b.dataset.abbr] - found[a.dataset.abbr]);

    // One visible grid: "To Find" and "All" use the first list, "Found" the second.
    let mainItems, foundItems;
    if (filtering || v === 'all') { mainItems = all; foundItems = []; }
    else { mainItems = looking; foundItems = foundRows; }
    if (!filtering && v === 'found' && byDay && foundRows.length) {
      const out = [];
      let key = null, header = null, count = 0;
      foundRows.forEach((li) => {
        const ts = found[li.dataset.abbr];
        const k = dayKey(ts);
        if (k !== key) {
          if (header) dayHeader(key, header, count);
          key = k; header = dayLabel(ts, now); count = 0;
          out.push(dayHeader(k, header, 0));
        }
        count++;
        out.push(li);
      });
      dayHeader(key, header, count);
      foundItems = out;
    }
    syncList(lookingList, mainItems);
    syncList(foundList, foundItems);
    const showFoundGrid = !filtering && v === 'found';
    $('lookingSection').hidden = showFoundGrid;
    $('foundSection').hidden = !showFoundGrid;

    const n = foundCount(state.game);
    $('lookingCount').textContent = String(TOTAL - n);
    $('foundCount').textContent = String(n);
    $('viewSeg').querySelectorAll('[data-view]').forEach((b) => {
      const on = b.dataset.view === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    $('segWrap').hidden = filtering;
    const note = $('filterNote');
    note.hidden = !filtering;
    if (filtering) note.textContent = all.length ? all.length + ' match' + (all.length === 1 ? '' : 'es') + ' for “' + query.trim() + '”' : '';

    const lookEmpty = $('lookingEmpty');
    lookEmpty.hidden = mainItems.length > 0;
    const lookHTML = filtering ? pal('wow') + '<span>No plates match “' + esc(query.trim()) + '”.</span>' : pal('cool') + '<span>You found every plate. What a trip!</span>';
    if (lookEmpty.innerHTML !== lookHTML) lookEmpty.innerHTML = lookHTML;
    lookingList.hidden = mainItems.length === 0;
    const foundEmpty = $('foundEmpty');
    foundEmpty.hidden = foundRows.length > 0;
    if (!foundEmpty.firstChild) foundEmpty.innerHTML = pal('smile') + '<span>Plates you find land here. Tap one on To Find, or type its name below.</span>';
    foundList.hidden = foundRows.length === 0;
    $('footerNote').hidden = filtering;

    renderHeader(n, now);
    renderBanner();
    playFlip(first, opts.moved);
  }

  function syncList(list, items) {
    // Only touch the DOM where the order actually differs (keeps animations smooth).
    let cursor = list.firstElementChild;
    for (const li of items) {
      if (li === cursor) { cursor = cursor.nextElementSibling; continue; }
      list.insertBefore(li, cursor);
    }
    while (cursor) { const next = cursor.nextElementSibling; cursor.remove(); cursor = next; }
  }

  // Shrink a long large title so it stays on one line; wrap only if still too long.
  function fitTitle() {
    const lt = $('largeTitle');
    lt.style.fontSize = '';
    lt.style.lineHeight = '';
    lt.style.whiteSpace = 'nowrap';
    let size = 30;
    while (size > 22 && lt.scrollWidth > lt.clientWidth) {
      size -= 1;
      lt.style.fontSize = size + 'px';
      lt.style.lineHeight = Math.round(size * 1.2) + 'px';
    }
    lt.style.whiteSpace = '';
  }
  root.addEventListener('resize', () => fitTitle());

  function renderBanner() {
    const b = $('tripBanner');
    const g = state.game;
    b.hidden = !g.endedAt;
    if (g.endedAt) $('tripBannerText').textContent = 'Trip finished ' + formatFoundTime(g.endedAt, Date.now()) + ' with ' + foundCount(g) + ' of ' + TOTAL + '.';
  }
  $('tripBanner').addEventListener('click', (e) => {
    const a = e.target.closest('[data-banner]');
    if (!a) return;
    if (a.dataset.banner === 'recap') Sheet.open(recapPage(state.game.id));
    if (a.dataset.banner === 'wrapped') { if (!Wrapped.play(state.game.id)) Sheet.open(recapPage(state.game.id)); }
    if (a.dataset.banner === 'resume') { state = resumeGame(state, state.game.id); commit(); toast({ text: 'Trip resumed', icon: 'check' }); }
    if (a.dataset.banner === 'new') newGameFlow();
  });

  function ago(ts, now) {
    const min = Math.round((now - ts) / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return min + ' min ago';
    if (min < 60 * 12) return Math.round(min / 60) + ' hr ago';
    return formatFoundTime(ts, now);
  }

  const CHIP = {
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L5 13.5h6L10 22l8-11.5h-6z" fill="currentColor"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>',
    flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4M5 4h12l-2.5 4L17 12H5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z" fill="currentColor"/><circle cx="12" cy="10" r="2.4" fill="var(--hero-a)"/></svg>',
  };
  let lastHeroCount = null;

  function renderHeader(n, now) {
    now = now || Date.now();
    const g = state.game;
    const title = g.name || 'The License Plate Game';
    const lt = $('largeTitle');
    if (lt.textContent !== title) {
      lt.textContent = title;
      fitTitle();
    }
    $('navTitle').textContent = title;
    document.title = g.name ? g.name + ' · The License Plate Game' : 'The License Plate Game';

    // Eyebrow: where the trip stands.
    const s = computeStats(g, now);
    const started = s.startedAt;
    const eb = $('heroEyebrow');
    const day = started ? Math.round((startOfDay(now) - startOfDay(started)) / 864e5) + 1 : 0;
    eb.classList.toggle('live', !!started && !g.endedAt);
    const liveOn = !!g.sync && Live.info().status === 'live';
    const paused = !!g.sync && Live.info().status === 'limited';
    $('eyebrowText').textContent = (g.endedAt ? 'Trip finished' : !started ? 'Ready when you are' : 'Day ' + day + ' · On the road') + (liveOn ? ' · Live' : paused ? ' · Sync paused' : '');
    eb.classList.toggle('synced', liveOn);

    // Progress card.
    const left = TOTAL - n;
    $('progressCount').textContent = String(n);
    $('navSub').textContent = n + ' of ' + TOTAL;
    $('pcBig').textContent = n === TOTAL ? 'All ' + TOTAL + ' found!' : n === 0 ? 'Let’s find some plates!' : left + (left === 1 ? ' plate' : ' plates') + ' to go!';
    $('progressPct').textContent = n === TOTAL ? 'Every state, DC, Ontario, Québec and Mexico!'
      : n === 0 ? 'Tap a plate below, or type its name.'
        : n >= 50 ? 'Almost there, eyes peeled!'
          : (() => { const next = [10, 25, 50].find((m) => m > n); const k = next - n; return k + ' more to the next ★'; })();
    const chips = [];
    if (s.today) chips.push(CHIP.bolt + '<span>' + s.today + ' today</span>');
    if (s.latest) chips.push(CHIP.clock + '<span>' + esc(PLATE_BY_ABBR[s.latest.abbr].name) + ' · ' + esc(ago(s.latest.ts, now)) + '</span>');
    const pins = Object.keys(g.locs).length;
    if (!s.today && pins) chips.push(CHIP.map + '<span>' + pins + ' on the map</span>');
    const html = chips.map((c) => '<span class="pc-chip">' + c + '</span>').join('');
    const chipEl = $('pcChips');
    if (chipEl.innerHTML !== html) chipEl.innerHTML = html;
    $('pcBarFill').style.width = (n / TOTAL * 100).toFixed(2) + '%';
    document.querySelectorAll('#pcBar .ms').forEach((m) => m.classList.toggle('hit', n >= +m.dataset.at));
    const mood = palMood(n, !!g.endedAt);
    const palEl = $('pcPal');
    if (palEl.dataset.mood !== mood) { palEl.dataset.mood = mood; palEl.innerHTML = pal(mood); }
    const prog = $('progress');
    prog.setAttribute('aria-valuenow', String(n));
    prog.setAttribute('aria-valuetext', n + ' of ' + TOTAL + ' plates found');
    prog.classList.toggle('complete', n === TOTAL);
    if (lastHeroCount != null && n > lastHeroCount && !reduceMotion()) {
      const num = $('progressCount');
      num.classList.remove('pc-pop'); void num.offsetWidth; num.classList.add('pc-pop');
      const pe = $('pcPal');
      pe.classList.remove('bounce'); void pe.offsetWidth; pe.classList.add('bounce');
    }
    lastHeroCount = n;
  }

  $('viewSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b || b.dataset.view === view()) return;
    const order = ['todo', 'found', 'all'];
    const dir = order.indexOf(b.dataset.view) > order.indexOf(view()) ? 1 : -1;
    state.ui.view = b.dataset.view;
    commit();
    if (!reduceMotion()) {
      document.querySelectorAll('.grid-section:not([hidden]) .tile-grid').forEach((el) =>
        el.animate([{ opacity: 0, transform: 'translateX(' + (dir * 24) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE }));
    }
  });

  /* ---------- Finding / un-finding ---------- */

  const snapshot = () => clone({ game: state.game, games: state.games, restore: state.restore });
  const restoreSnap = (s) => { state.game = s.game; state.games = s.games; state.restore = s.restore; };
  // A tile that leaves the view it's in gets a little "pop" ghost instead of just vanishing.
  const leavesView = (abbr, nowFound) => !query && ((view() === 'todo' && nowFound) || (view() === 'found' && !nowFound));

  const myName = () => (state.settings.liveName || '').trim();

  /** Asks once for this phone's name, so finds (and live updates) say who spotted them. */
  async function askNameOnce(reason) {
    if (myName() || state.ui.nameAsked) return;
    state.ui.nameAsked = true;
    saveQuiet();
    const r = await showAlert({
      title: 'What’s your name?',
      message: reason || 'Plates you mark on this phone will say you spotted them. You can change who spotted a plate on its page.',
      input: { placeholder: 'Your name', maxLength: 30, autocapitalize: 'words' },
      buttons: [{ label: 'Not Now', style: 'cancel', value: false }, { label: 'Save', style: 'preferred', value: true }],
    });
    const name = (r.text || '').trim().slice(0, 30);
    if (r.value && name) { state.settings.liveName = name; commit(); toast({ text: 'Hi, ' + name + '!', icon: 'check', duration: 2500 }); }
  }

  /** What's only knowable at the moment of a find: how it was entered, by whom, on which phone, and the GPS fix. */
  function captureFind(abbr, now, how, typed, loc) {
    const g = state.game, i = { how: how || 'tap', at: now, v: APP_VERSION, tz: -new Date(now).getTimezoneOffset() };
    try { i.zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* ignore */ }
    if (typed) i.typed = String(typed).trim().slice(0, 40);
    const me = myName();
    if (me) i.tapBy = me;
    try { i.dev = Live.device(); } catch (e) { /* ignore */ }
    i.online = navigator.onLine !== false;
    i.homeApp = navigator.standalone === true || !!(root.matchMedia && root.matchMedia('(display-mode: standalone)').matches);
    if (g.sync) i.live = true;
    if (g.name) i.trip = g.name;
    i.locOn = !!(state.settings.location && state.ui.locGranted);
    const last = Loc.last();
    if (loc) {
      i.locWhen = 'now';
      if (isNum(loc.t)) i.fixAgeS = Math.round((now - loc.t) / 1000);
      if (isNum(loc.aa)) i.altAcc = Math.round(loc.aa);
    } else if (last) {
      i.lastFixAgeS = Math.round((now - last.t) / 1000);
    }
    i.screen = document.visibilityState || '';
    i.view = state.ui.view || '';
    return i;
  }

  function findPlate(abbr, how, typed) {
    const p = PLATE_BY_ABBR[abbr];
    if (state.game.found[abbr]) return false;
    const before = snapshot();
    const prev = foundCount(state.game);
    const now = Date.now();
    const wasEnded = !!state.game.endedAt;
    if (leavesView(abbr, true)) ghostTile(rowEls.get(abbr), true);
    const loc = Loc.forFind(abbr, now);
    const info = captureFind(abbr, now, how, typed, loc);
    state = markFound(state, abbr, now, loc);
    state.game.info[abbr] = Object.assign(info, { locWhen: loc ? 'now' : Loc.wanted() && state.ui.locAsked ? 'waiting' : 'off' });
    if (wasEnded) info.resumed = true;
    // Whoever taps it gets the credit; it can be changed on the plate's page.
    const me = myName();
    if (me) state.game.notes[abbr] = Object.assign({}, state.game.notes[abbr], { by: me });
    commit({ animate: true, moved: abbr });
    requestPersist();
    if (wasEnded) toast({ text: 'Trip resumed', duration: 2500 });
    toast({
      text: 'Found ' + p.name + '!', badge: abbr, duration: 5000,
      action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit({ animate: true, moved: abbr }); } },
    });
    celebrateProgress(prev, foundCount(state.game));
    return true;
  }

  function unfindPlate(abbr) {
    const p = PLATE_BY_ABBR[abbr];
    const before = snapshot();
    if (leavesView(abbr, false)) ghostTile(rowEls.get(abbr), false);
    state = markNotFound(state, abbr);
    commit({ animate: true, moved: abbr });
    toast({
      text: p.name + ' moved back to To Find', duration: 5000,
      action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit({ animate: true, moved: abbr }); } },
    });
  }

  function celebrateProgress(prev, now) {
    const messages = { 10: '10 plates found! Nice start.', 25: '25 plates! Almost halfway there.', 50: '50 plates! Just 3 to go.' };
    MILESTONES.forEach((m) => { if (prev < m && now >= m) toast({ text: messages[m], icon: 'star', duration: 4000 }); });
    if (prev < TOTAL && now === TOTAL) {
      setTimeout(() => {
        confetti();
        const s = computeStats(state.game, Date.now());
        showAlert({
          title: 'You found all ' + TOTAL + '!',
          message: 'Every state, DC, Ontario, Québec and Mexico' + (s.runningMs >= 60000 ? ' in ' + formatDuration(s.runningMs) : '') + '. What a road trip!',
          buttons: [{ label: 'Hooray!', style: 'cancel', value: false }, { label: 'See Trip Recap', style: 'preferred', value: true }],
        }).then((r) => { if (r.value) Sheet.open(recapPage(state.game.id)); });
      }, 450);
    }
  }

  // Tap an unfound plate to find it, or a found one for its details.
  // Touch and hold a found plate to remove it (after a confirmation).
  let press = null;
  function onListClick(e) {
    const li = e.target.closest('.row-item');
    if (!li) return;
    const abbr = li.dataset.abbr;
    if (press && press.fired && press.abbr === abbr) { press = null; return; }
    if (state.game.found[abbr]) { hidePanel(); openDetail(state.game.id, abbr); } else findPlate(abbr, 'tap');
  }
  async function confirmRemove(abbr) {
    const p = PLATE_BY_ABBR[abbr];
    const r = await showAlert({
      title: 'Remove ' + p.name + '?',
      message: p.name + ' will move back to To Find, along with where and when you spotted it.',
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Remove', style: 'destructive', value: true }],
    });
    if (r.value && state.game.found[abbr]) unfindPlate(abbr);
  }
  function onPressStart(e) {
    const li = e.target.closest('.row-item');
    if (!li || e.button > 0) return;
    const abbr = li.dataset.abbr;
    press = { abbr, fired: false, x: e.clientX, y: e.clientY, timer: setTimeout(() => {
      if (!state.game.found[abbr] || !press || press.abbr !== abbr) return;
      press.fired = true;
      hidePanel();
      li.classList.add('pressed');
      setTimeout(() => li.classList.remove('pressed'), 220);
      confirmRemove(abbr);
    }, 520) };
  }
  function onPressMove(e) {
    if (press && !press.fired && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.timer); press = null; }
  }
  function onPressEnd() { if (press && !press.fired) { clearTimeout(press.timer); press = null; } }
  [lookingList, foundList].forEach((list) => {
    list.addEventListener('click', onListClick);
    list.addEventListener('pointerdown', onPressStart);
    list.addEventListener('pointermove', onPressMove);
    list.addEventListener('pointerup', onPressEnd);
    list.addEventListener('pointercancel', onPressEnd);
    list.addEventListener('contextmenu', (e) => { if (e.target.closest('.row-item')) e.preventDefault(); });
  });

  /* ---------- Quick-add field ---------- */

  const form = $('quickAdd');
  const input = $('quickInput');
  const panel = $('suggestions');
  const clearBtn = $('clearBtn');
  let activeIndex = -1;
  let panelItems = [];

  function suggestionHTML(abbr, i) {
    const p = PLATE_BY_ABBR[abbr];
    const isFound = !!state.game.found[abbr];
    return '<li role="option" id="sug-' + i + '" class="sug' + (isFound ? ' found' : '') + '" data-abbr="' + abbr + '" aria-selected="false">' +
      badge(abbr) +
      '<span class="sug-name">' + esc(p.name) + '</span>' +
      (isFound ? '<span class="sug-found">' + ICON.check + 'Found</span>' : '<span class="sug-region">' + REGION_LABEL[regionOf(abbr)] + '</span>') +
      '</li>';
  }

  function showSuggestions(list, heading) {
    panelItems = list;
    activeIndex = -1;
    if (!list.length) { hidePanel(); return; }
    panel.innerHTML = (heading ? '<li class="sug-heading" role="presentation">' + esc(heading) + '</li>' : '') +
      list.map(suggestionHTML).join('');
    openPanel();
  }

  function showPanelMessage(title, detail) {
    panelItems = [];
    activeIndex = -1;
    panel.innerHTML = '<li class="sug-message" role="presentation"><strong>' + esc(title) + '</strong>' + (detail ? '<span>' + esc(detail) + '</span>' : '') + '</li>';
    openPanel();
  }

  function openPanel() {
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    fitPanel();
  }
  function hidePanel() {
    panel.hidden = true;
    panel.innerHTML = '';
    panelItems = [];
    activeIndex = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  // The list opens upward from the field, so it must fit between the field and the top of the screen.
  function fitPanel() {
    if (panel.hidden) return;
    const vv = root.visualViewport;
    const visibleTop = vv ? vv.offsetTop : 0;
    const safeTop = parseFloat(getComputedStyle(docEl).getPropertyValue('--safe-t')) || 0;
    const fieldTop = form.querySelector('.search-field').getBoundingClientRect().top;
    panel.style.maxHeight = Math.max(120, fieldTop - visibleTop - safeTop - 22) + 'px';
  }

  function setQuery(v) {
    query = v;
    clearBtn.hidden = !v;
    render();
  }

  function liveSuggest() {
    const v = input.value;
    if (!norm(v)) { hidePanel(); return; }
    showSuggestions(searchPlates(v).slice(0, 6).map((r) => r.abbr));
  }

  input.addEventListener('input', () => {
    setQuery(input.value);
    liveSuggest();
    if (input.value && root.scrollY > $('segWrap').offsetTop) root.scrollTo({ top: 0 });
  });
  input.addEventListener('focus', () => { if (input.value) liveSuggest(); });
  input.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement !== input) hidePanel(); }, 120); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!panelItems.length) return;
      e.preventDefault();
      activeIndex = (activeIndex + (e.key === 'ArrowDown' ? 1 : -1) + panelItems.length) % panelItems.length;
      panel.querySelectorAll('.sug').forEach((el, i) => el.setAttribute('aria-selected', String(i === activeIndex)));
      input.setAttribute('aria-activedescendant', 'sug-' + activeIndex);
    } else if (e.key === 'Escape') {
      if (!panel.hidden) { e.preventDefault(); hidePanel(); } else if (input.value) { input.value = ''; setQuery(''); }
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (activeIndex >= 0 && panelItems[activeIndex]) { addFromQuickAdd(panelItems[activeIndex], 'pick'); return; }
    const r = resolveInput(input.value);
    if (r.kind === 'empty') { input.focus(); return; }
    if (r.kind === 'match') { addFromQuickAdd(r.abbr, 'typed'); return; }
    if (r.kind === 'ambiguous') {
      const wa = r.abbrs.length === 2 && r.abbrs.includes('WA') && r.abbrs.includes('DC');
      showSuggestions(r.abbrs, wa ? 'Washington state or DC?' : r.abbrs.length === 1 ? 'Did you mean…' : 'Which one did you mean?');
      return;
    }
    showPanelMessage('No match for “' + input.value.trim() + '”', 'Check the spelling, or try the abbreviation (like TX or ON).');
  });
  // Tapping + must not blur the input (keeps the keyboard up).
  $('goBtn').addEventListener('mousedown', (e) => { if (document.activeElement === input) e.preventDefault(); });

  // Tapping a suggestion must not blur the input (keeps the keyboard up).
  panel.addEventListener('mousedown', (e) => e.preventDefault());
  panel.addEventListener('click', (e) => {
    const li = e.target.closest('.sug');
    if (li) addFromQuickAdd(li.dataset.abbr, 'pick');
  });

  function addFromQuickAdd(abbr, how) {
    const p = PLATE_BY_ABBR[abbr];
    const typed = input.value;
    input.value = '';
    hidePanel();
    if (document.activeElement !== input) input.focus({ preventScroll: true });
    if (state.game.found[abbr]) {
      setQuery('');
      toast({ text: 'Already found ' + p.name + '!', badge: abbr, duration: 2500 });
      return;
    }
    query = '';
    clearBtn.hidden = true;
    findPlate(abbr, how || 'typed', typed);
  }

  clearBtn.addEventListener('mousedown', (e) => e.preventDefault());
  clearBtn.addEventListener('click', () => {
    input.value = '';
    setQuery('');
    hidePanel();
    input.focus();
  });

  /* ---------- Header: large title that collapses on scroll ---------- */

  const largeTitle = $('largeTitle');
  let ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = root.scrollY;
      const safeTop = parseFloat(getComputedStyle(docEl).getPropertyValue('--safe-t')) || 0;
      const titleBottom = $('hero').offsetTop + largeTitle.offsetTop + largeTitle.offsetHeight;
      docEl.classList.toggle('title-collapsed', docEl.dataset.tab === 'plates' && y + safeTop + 44 > titleBottom - 6);
      fitPanel();
    });
  }
  root.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Keyboard / visual viewport ---------- */

  function onViewport() {
    const vv = root.visualViewport;
    if (!vv) return;
    const kb = Math.max(0, root.innerHeight - vv.height - vv.offsetTop);
    docEl.style.setProperty('--kb', kb + 'px');
    docEl.style.setProperty('--vv-top', vv.offsetTop + 'px');
    docEl.style.setProperty('--vv-h', vv.height + 'px');
    docEl.classList.toggle('keyboard-open', kb > 80);
    measureDock();
    fitPanel();
  }
  if (root.visualViewport) {
    root.visualViewport.addEventListener('resize', onViewport);
    root.visualViewport.addEventListener('scroll', onViewport);
  }

  /* ---------- Theme ---------- */

  function applyTheme() {
    const a = state.settings.appearance;
    try { GLMap.onTheme(); } catch (e) { /* map not set up yet */ }
    if (a === 'system') delete docEl.dataset.theme; else docEl.dataset.theme = a;
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((m) => {
      if (!m.dataset.media) m.dataset.media = m.getAttribute('media') || '';
      if (a === 'system') {
        m.setAttribute('media', m.dataset.media);
        m.setAttribute('content', m.dataset.media.includes('dark') ? '#141133' : '#f7f1e3');
      } else {
        m.removeAttribute('media');
        m.setAttribute('content', a === 'dark' ? '#141133' : '#f7f1e3');
      }
    });
  }

  /* ---------- Confetti ---------- */

  function confetti() {
    if (reduceMotion()) return;
    const c = $('confetti');
    const ctx = c.getContext('2d');
    const dpr = root.devicePixelRatio || 1;
    const W = root.innerWidth, H = root.innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    c.hidden = false;
    ctx.scale(dpr, dpr);
    const colors = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#007AFF', '#5856D6', '#AF52DE', '#FF2D55'];
    const parts = Array.from({ length: 170 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.4,
      y: H * 0.3 + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 11,
      vy: -Math.random() * 11 - 4,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      w: 6 + Math.random() * 5,
      h: 9 + Math.random() * 7,
      color: colors[(Math.random() * colors.length) | 0],
    }));
    const start = performance.now();
    function frame(t) {
      const el = t - start;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of parts) {
        p.vy += 0.28; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y < H + 20) alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, Math.min(1, (4200 - el) / 800));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
        ctx.restore();
      }
      if (alive && el < 4200) requestAnimationFrame(frame);
      else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); c.hidden = true; }
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Share, copy, export, import ---------- */

  const appUrl = () => location.origin + location.pathname;
  const gameLink = () => appUrl() + '#game=' + encodeGame(state.game) + liveParam(state.game.sync);

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* fall through */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  async function shareLink(data) {
    if (navigator.share) {
      try { await navigator.share(data); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    }
    if (await copyText(data.url)) { toast({ text: 'Link copied', icon: 'check' }); return 'copied'; }
    await showAlert({ title: 'Copy this link', message: data.url, buttons: [{ label: 'OK', style: 'cancel' }] });
    return 'shown';
  }

  function shareApp() {
    return shareLink({ title: 'The License Plate Game', text: 'Play the license plate game with me! It works offline.', url: appUrl() });
  }

  function shareGame() {
    const n = foundCount(state.game);
    const nm = state.game.name ? '“' + state.game.name + '”: ' : '';
    return shareLink({ title: 'The License Plate Game', text: nm + n + ' of ' + TOTAL + ' plates found. Open to pick up where I left off:', url: gameLink() });
  }

  async function exportBackup() {
    const now = Date.now();
    const json = JSON.stringify(makeBackup(state, now), null, 2);
    const d = new Date(now);
    const pad = (x) => String(x).padStart(2, '0');
    const filename = 'license-plate-game-backup-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
    try {
      const file = new File([json], filename, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'The License Plate Game backup' });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast({ text: 'Backup saved as ' + filename, icon: 'check', duration: 4000 });
  }

  const fileInput = $('fileInput');
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    let backup;
    try {
      if (file.size > 2e7) throw new Error('That file is too large to be a backup.');
      backup = parseBackup(await file.text());
    } catch (e) {
      await showAlert({ title: "Couldn't import backup", message: e.message || 'The file could not be read.', buttons: [{ label: 'OK', style: 'cancel' }] });
      return;
    }
    if (!backup.games.length) { offerImport(backup.game, 'backup'); return; }
    Sheet.close();
    const all = [backup.game].concat(backup.games);
    const r = await showAlert({
      title: 'Restore backup?',
      message: 'This backup has ' + all.length + ' games. Games already on this phone are combined with their copies; the others are added to Trips. Nothing is deleted.',
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Restore', style: 'preferred', value: true }],
    });
    if (!r.value) return;
    const before = snapshot();
    const res = addGames(state, all);
    state = res.state;
    commit({ animate: true });
    toast({ text: 'Backup restored: ' + res.added + ' added, ' + res.merged + ' combined.', icon: 'check', duration: 6000,
      action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit({ animate: true }); } } });
  });

  /** One tap: read a game link from the clipboard (iOS shows a "Paste" bubble). Falls back to a text box. */
  async function pasteGameLink() {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        const game = parseGameLink(text);
        if (game) { offerImport(game, 'link'); return; }
      }
    } catch (e) { /* permission refused or not supported: use the text box */ }
    importLinkPrompt();
  }

  async function importLinkPrompt() {
    const r = await showAlert({
      title: 'Paste Game Link',
      message: 'Paste a progress link someone shared with you.',
      input: { placeholder: 'Paste link here', autocapitalize: 'off' },
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Import', style: 'preferred', value: true }],
    });
    if (!r.value) return;
    const game = parseGameLink(r.text);
    if (!game) {
      await showAlert({ title: "That link didn't work", message: 'Make sure you pasted the whole link, including the part after “#game=”.', buttons: [{ label: 'OK', style: 'cancel' }] });
      return;
    }
    offerImport(game, 'link');
  }

  // iPhone Safari tab (not the Home Screen app): the two keep separate games.
  const inSafariTab = () => navigator.standalone === false &&
    !(root.matchMedia && root.matchMedia('(display-mode: standalone)').matches);

  async function offerImport(incoming, source, link) {
    Sheet.close();
    if (incoming.sync && state.game.sync && incoming.sync.topic === state.game.sync.topic) {
      state = applyImport(state, incoming, 'merge', Date.now());
      commit();
      toast({ text: 'You’re already in this live trip.', icon: 'check', duration: 4000 });
      return;
    }
    const n = foundCount(incoming);
    const cur = foundCount(state.game);
    const what = source === 'backup' ? 'Import this backup?' : 'Import this game?';
    const label = incoming.name ? '“' + incoming.name + '”\n' : '';
    const handoff = source === 'link' && link && inSafariTab();
    const note = (incoming.sync ? '\n\nIt’s a live trip: plates found on any phone show up on all of them.' : '') +
      (handoff ? '\n\nThis opened in Safari. If you play from the Home Screen app, choose “Copy for Home Screen App” instead.' : '');
    const copyBtn = { label: 'Copy for Home Screen App', style: 'default', value: 'copy' };
    let mode = null;
    if (cur === 0) {
      const r = await showAlert({
        title: what, message: label + n + ' of ' + TOTAL + ' found.' + note,
        buttons: handoff
          ? [{ label: 'Import Here in Safari', style: 'default', value: 'replace' }, Object.assign({}, copyBtn, { style: 'preferred' }), { label: 'Cancel', style: 'cancel', value: null }]
          : [{ label: 'Cancel', style: 'cancel', value: null }, { label: 'Import', style: 'preferred', value: 'replace' }],
      });
      mode = r.value;
    } else {
      const r = await showAlert({
        title: what,
        message: label + n + ' of ' + TOTAL + ' found.\nYour current game has ' + cur + ' found.' + note +
          '\n\nMerge combines both lists. New Game keeps yours in Trips.',
        buttons: [
          { label: 'Merge Both Lists', style: 'default', value: 'merge' },
          { label: 'Play as a New Game', style: 'default', value: 'new' },
          { label: 'Replace My Game', style: 'destructive', value: 'replace' },
        ].concat(handoff ? [copyBtn] : [], [{ label: 'Cancel', style: 'cancel', value: null }]),
      });
      mode = r.value;
    }
    if (mode === 'copy') {
      const copied = await copyText(link);
      await showAlert({
        title: copied ? 'Link copied' : 'Copy this link',
        message: (copied ? '' : link + '\n\n') + 'Now open The License Plate Game from your Home Screen and tap More › Paste Game Link.',
        buttons: [{ label: 'OK', style: 'cancel' }],
      });
      return;
    }
    if (!mode) return;
    const before = snapshot();
    state = applyImport(state, incoming, mode, Date.now());
    commit();
    requestPersist();
    const total = foundCount(state.game);
    toast({
      text: (state.game.sync ? 'Joined the live trip. ' : mode === 'merge' ? 'Merged. ' : mode === 'new' ? 'Added as a new game. ' : 'Imported. ') + total + ' of ' + TOTAL + ' found.', icon: 'check', duration: 6000,
      action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit(); } },
    });
    if (state.game.sync) setTimeout(() => askNameOnce('So everyone in the trip sees who spotted each plate. You can change who spotted a plate on its page.'), 900);
  }

  async function checkHashForGame() {
    const hash = location.hash;
    const m = /[#&]game=([A-Za-z0-9_-]+)/.exec(hash);
    if (!m) return;
    // Strip the hash right away so a refresh never re-triggers the prompt.
    history.replaceState(null, '', location.pathname + location.search);
    let game;
    try { game = decodeGame(m[1]); const lv = parseLiveParam(hash); if (lv) game.sync = lv; } catch (e) {
      await showAlert({ title: "This game link didn't work", message: 'It may have been cut off when it was copied. Ask for the link again.', buttons: [{ label: 'OK', style: 'cancel' }] });
      return;
    }
    offerImport(game, 'link', location.origin + location.pathname + '#game=' + m[1] + liveParam(game.sync));
  }

  /* ---------- Reset and restore ---------- */

  async function resetFlow() {
    const a = await showAlert({
      title: 'Reset game?', message: state.game.sync ? 'This will clear all found plates on this phone and leave the live trip. Other phones keep theirs.' : 'This will clear all found plates.',
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Reset', style: 'destructive', value: true }],
    });
    if (!a.value) { Sheet.close(); return false; }
    const b = await showAlert({
      title: 'Are you sure?', message: "This can't be undone.",
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Yes, Reset Everything', style: 'destructive', value: true }],
    });
    if (!b.value) { Sheet.close(); return false; }
    const had = foundCount(state.game) > 0;
    state = applyReset(state, Date.now());
    commit({ animate: true });
    Sheet.close();
    toast({ text: had ? 'Game reset. You can restore it from the menu.' : 'Game reset.', duration: 5000 });
    return true;
  }

  async function restoreFlow() {
    if (!state.restore) return;
    const n = foundCount(state.restore.game);
    const cur = foundCount(state.game);
    const r = await showAlert({
      title: 'Restore last game?',
      message: 'Brings back your previous game with ' + n + ' of ' + TOTAL + ' found.' + (cur ? ' The ' + cur + ' plate' + (cur === 1 ? '' : 's') + ' in your current game will be replaced.' : ''),
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Restore', style: 'preferred', value: true }],
    });
    if (!r.value) return;
    state = applyRestore(state);
    commit();
    Sheet.close();
    toast({ text: 'Restored. ' + foundCount(state.game) + ' of ' + TOTAL + ' found.', icon: 'check' });
  }

  /* ---------- Sheet pages ---------- */

  function cell({ action, icon, color, label, value, chevron, cls }) {
    return '<button type="button" class="cell ' + (cls || '') + '" data-action="' + action + '">' +
      (icon ? '<span class="cell-icon" style="background:' + color + '">' + ICON[icon] + '</span>' : '') +
      '<span class="cell-label">' + esc(label) + '</span>' +
      (value != null ? '<span class="cell-value">' + esc(value) + '</span>' : '') +
      (chevron ? '<span class="cell-chevron">' + ICON.chevronRight + '</span>' : '') +
      '</button>';
  }
  const group = (inner, header, footer) =>
    (header ? '<h3 class="group-header">' + esc(header) + '</h3>' : '') +
    '<div class="cell-group">' + inner + '</div>' +
    (footer ? '<p class="group-footer">' + footer + '</p>' : '');

  const moreTab = {
    title: 'More',
    render() {
      const restore = state.restore
        ? group(cell({ action: 'restore', icon: 'restore', color: 'var(--teal)', label: 'Restore Last Game', value: foundCount(state.restore.game) + ' found' }),
          null, 'Available until you find a new plate.')
        : '';
      const ap = { system: 'System', light: 'Light', dark: 'Dark' }[state.settings.appearance];
      return '<h1 class="page-title">More</h1>' +
        '<div class="cell-group first">' +
          cell({ action: 'shareGame', icon: 'qr', color: 'var(--accent)', label: 'Share This Trip', chevron: true }) +
          cell({ action: 'join', icon: 'scan', color: 'var(--blue)', label: 'Join a Trip' }) +
          cell({ action: 'shareApp', icon: 'share', color: 'var(--green)', label: 'Share the App' }) +
        '</div>' +
        group(
          (state.game.endedAt ? '' : toggleCell('keepAwake', 'Keep Screen On', state.settings.keepAwake, false, 'sun', 'var(--orange)')) +
          cell({ action: 'offlineMaps', icon: 'download', color: 'var(--green)', label: 'Offline Maps', chevron: true }),
          'While Driving', state.game.endedAt ? '' : 'Keeps the route recording. Keep your phone plugged in.') +
        group(
          cell({ action: 'settings', icon: 'gear', color: 'var(--gray)', label: 'Settings', chevron: true }) +
          cell({ action: 'export', icon: 'export', color: 'var(--gray)', label: 'Export Backup' }) +
          cell({ action: 'import', icon: 'import', color: 'var(--gray)', label: 'Import Backup' }),
          'App') +
        restore +
        '<div class="danger-zone">' + group(cell({ action: 'reset', label: 'Reset Game', cls: 'destructive centered' })) + '</div>' +
        '<p class="version">The License Plate Game ' + APP_VERSION + '<br>Contact: <a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a></p>';
    },
    actions: {
      keepAwake: () => toggleKeepAwake(),
      roadFill: () => { state.settings.roadFill = !state.settings.roadFill; commit(); if (state.settings.roadFill) GapFill.soon(300); },
      offlineMaps: () => Sheet.push(offlinePage),
      shareGame: () => Sheet.push(sharePage),
      shareApp: shareApp,
      export: exportBackup,
      import: () => fileInput.click(),
      scan: () => Scanner.open(),
      pasteLink: pasteGameLink,
      join: () => Scanner.open(),
      settings: () => Sheet.push(settingsPage),
      restore: restoreFlow,
      reset: resetFlow,
    },
  };

  function statRow(label, value, sub) {
    return '<div class="cell static"><span class="cell-label">' + esc(label) + '</span><span class="cell-value strong">' + esc(value) +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></div>';
  }



  function toggleCell(action, label, on, disabled, icon, color) {
    return '<button type="button" class="cell toggle-cell" role="switch" aria-checked="' + on + '" data-action="' + action + '"' + (disabled ? ' disabled' : '') + '>' +
      (icon ? '<span class="cell-icon" style="background:' + color + '">' + ICON[icon] + '</span>' : '') +
      '<span class="cell-label">' + esc(label) + '</span><span class="switch' + (on ? ' on' : '') + '" aria-hidden="true"></span></button>';
  }

  function locationSettings() {
    const st = Loc.status();
    const msg = {
      unsupported: 'This browser can’t share your location.',
      off: 'Finds are saved without a location.',
      denied: 'Location access is turned off for this app. On your iPhone, open Settings › Privacy & Security › Location Services › Safari Websites and choose “While Using the App”.',
      on: 'Each find saves where you were. Everything stays on this phone.',
      waiting: 'Waiting for permission. If nothing happens, check Settings › Privacy & Security › Location Services › Safari Websites.',
      notyet: 'You’ll be asked for permission when you find your next plate.',
    }[st];
    return '<h3 class="group-header">Location</h3>' +
      '<div class="cell-group">' +
        toggleCell('locToggle', 'Save Location With Finds', state.settings.location, st === 'unsupported') +
        toggleCell('trackToggle', 'Record Route While Open', state.settings.track && state.settings.location, !state.settings.location) +
        toggleCell('roadFill', 'Fill Gaps Along Roads', state.settings.roadFill) +
      '</div>' +
      '<p class="group-footer">' + esc(msg) + '</p>' +
      '<p class="group-footer small">Fill Gaps draws the roads you most likely drove while the app was closed (dotted on the map). Routes from ' +
        '<a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS e.V.</a>, data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors. ' +
        'Address search when moving a pin: <a href="https://nominatim.openstreetmap.org/" target="_blank" rel="noopener">OpenStreetMap Nominatim</a> (only when you tap Search).</p>' +
      '<h3 class="group-header">Distances</h3>' +
      '<div class="cell-group pad">' + segmented('units', [['mi', 'Miles'], ['km', 'Kilometers']], state.settings.units) + '</div>';
  }

  function segmented(name, options, current) {
    return '<div class="segmented" role="radiogroup">' + options.map(([v, l]) =>
      '<button type="button" role="radio" aria-checked="' + (v === current) + '" class="' + (v === current ? 'selected' : '') + '" data-action="' + name + '" data-value="' + v + '">' + esc(l) + '</button>').join('') + '</div>';
  }

  const settingsPage = {
    title: 'Settings',
    render() {
      return '<div class="page-pad">' +
        '<h3 class="group-header">Your Name</h3>' +
        '<div class="cell-group pad"><input class="field" id="myName" type="text" maxlength="30" placeholder="e.g. Ellie" autocapitalize="words" autocomplete="off" autocorrect="off" enterkeyhint="done" value="' + esc(myName()) + '"></div>' +
        '<p class="group-footer">Plates you mark on this phone say you spotted them. To credit someone else, open the plate and change Spotted By.</p>' +
        '<h3 class="group-header">Appearance</h3>' +
        '<div class="cell-group pad">' + segmented('appearance', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], state.settings.appearance) + '</div>' +
        locationSettings() +
        '<h3 class="group-header">Sort Found Plates</h3>' +
        '<div class="cell-group pad">' + segmented('foundSort', [['alpha', 'A to Z'], ['recent', 'Recently Found']], state.settings.foundSort) + '</div>' +
        '<p class="group-footer">Progress saves automatically on this phone. Export a backup before a long trip.</p>' +
        '</div>';
    },
    mounted(el) {
      const input = el.querySelector('#myName');
      input.addEventListener('input', () => { state.settings.liveName = input.value.trim().slice(0, 30); saveQuiet(); });
      input.addEventListener('change', () => { try { Live.sendNow(); } catch (e) { /* not live */ } });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    },
    actions: {
      appearance: (el) => { state.settings.appearance = el.dataset.value; applyTheme(); commit(); },
      foundSort: (el) => { state.settings.foundSort = el.dataset.value; commit({ animate: true }); },
      units: (el) => { state.settings.units = el.dataset.value; commit(); },
      locToggle: () => {
        state.settings.location = !state.settings.location;
        if (state.settings.location) { state.ui.locAsked = true; Loc.start(); } else Loc.stop();
        commit();
      },
      trackToggle: () => { state.settings.track = !state.settings.track; commit(); },
      keepAwake: () => toggleKeepAwake(),
      roadFill: () => { state.settings.roadFill = !state.settings.roadFill; commit(); if (state.settings.roadFill) GapFill.soon(300); },
    },
  };

  const sharePage = {
    title: 'Share Trip',
    render() {
      Live.ensureOn();
      const link = gameLink();
      let qr = '';
      try { qr = QR.toSvg(link); } catch (e) { qr = '<p class="group-footer">This game is too large for a QR code. Use Share Link instead.</p>'; }
      const n = foundCount(state.game);
      return '<div class="page-pad">' +
        '<div class="share-card">' +
          '<div class="qr">' + qr + '</div>' +
          '<p class="share-title">' + esc(state.game.name || 'Your game') + '</p>' +
          '<p class="share-sub">' + n + ' of ' + TOTAL + ' found</p>' +
        '</div>' +
        '<div class="btn-stack">' +
          '<button type="button" class="btn primary" data-action="share">' + ICON.share + 'Share Link</button>' +
          '<button type="button" class="btn secondary" data-action="copy">' + ICON.link + 'Copy Link</button>' +
        '</div>' +
        '<div class="live-note">' + ICON.live + '<span><strong>Live trip:</strong> every phone that joins sees new finds within seconds.</span></div>' +
        '<p class="group-footer">On the other phone, open the app from the Home Screen, go to More › Join a Trip, and scan this code. A texted link works too: copy it, then tap Paste a Link Instead.</p>' +
        '</div>';
    },
    mounted() { setTimeout(() => askNameOnce('So everyone who joins sees who spotted each plate. You can change who spotted a plate on its page.'), 500); },
    actions: {
      share: shareGame,
      copy: async () => { toast(await copyText(gameLink()) ? { text: 'Link copied', icon: 'check' } : { text: "Couldn't copy the link" }); },
    },
  };

  /* ---------- Location (saved with each find, plus the route while the app is open) ----------
   * Web apps can only use GPS while they're on screen, so the route is recorded
   * whenever the app is open; each find gets the position at the moment of the tap. */

  let saveTimer = null;
  function saveQuiet() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try { Live.beforeSave(); } catch (e) { /* set up later in the file */ }
    saveState(storage, state);
  }
  function saveSoon() {
    if (!saveTimer) saveTimer = setTimeout(saveQuiet, 30000);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer) saveQuiet(); });
  root.addEventListener('pagehide', () => { if (saveTimer) saveQuiet(); });

  const Loc = (function () {
    let watchId = null;
    let last = null;
    let pending = [];
    let denied = false, blockedTold = false;
    const supported = () => !!(navigator.geolocation && navigator.geolocation.watchPosition);
    const wanted = () => supported() && state.settings.location;

    function toLoc(pos) {
      const c = pos.coords;
      return { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, aa: c.altitudeAccuracy, spd: c.speed, hd: c.heading, t: Date.now(), ft: pos.timestamp };
    }
    function onFix(pos) {
      const l = toLoc(pos);
      last = l;
      denied = false;
      if (!state.ui.locGranted) { state.ui.locGranted = true; saveQuiet(); Sheet.refresh(); }
      if (pending.length) {
        const waiting = pending;
        pending = [];
        let changed = false;
        waiting.forEach(({ abbr, ts }) => {
          const next = setFindLocation(state, abbr, ts, l);
          if (next !== state) {
            state = next; changed = true;
            const i = state.game.info[abbr];
            if (i) { i.locWhen = 'later'; i.locLagS = Math.round((l.t - ts) / 1000); if (isNum(l.aa)) i.altAcc = Math.round(l.aa); }
          }
        });
        if (changed) { commit(); MapView.refresh(); }
      }
      const g = state.game;
      if (state.settings.track && !g.endedAt && foundCount(g) > 0 && l.acc <= 150) {
        if (addTrackPoint(state, l.t, l.lat, l.lon)) { saveSoon(); MapView.refreshRoute(); GapFill.soon(); }
      }
      MapView.onFix(l);
    }
    function onErr(e) {
      if (e && e.code === 1) {
        if (pending.length && !blockedTold) {
          blockedTold = true;
          toast({ text: 'Location is blocked for this app, so this plate has no spot. Allow it in iPhone Settings › Privacy › Location Services.', duration: 7000 });
        }
        denied = true;
        pending = [];
        state.ui.locGranted = false;
        stop();
        saveQuiet();
        Sheet.refresh();
      }
    }
    function start() {
      if (watchId != null || !wanted() || document.visibilityState === 'hidden') return;
      try {
        watchId = navigator.geolocation.watchPosition(onFix, onErr, { enableHighAccuracy: true, maximumAge: 5000, timeout: 60000 });
      } catch (e) { watchId = null; }
    }
    function stop() {
      if (watchId != null) { try { navigator.geolocation.clearWatch(watchId); } catch (e) { /* ignore */ } }
      watchId = null;
    }
    const fresh = () => (last && Date.now() - last.t < 45000 ? last : null);

    /** At the moment of a find: returns a position now if we have a fresh one, otherwise attaches one shortly. */
    function forFind(abbr, ts) {
      if (!wanted() || !state.ui.locAsked) return null;
      const f = fresh();
      if (f) return f;
      waitFor(abbr, ts);
      return null;
    }
    /** No recent reading: ask the iPhone for one right away (when you're standing still it sends few on its own).
     *  If nothing comes within 30 seconds, use the last reading from the past 15 minutes, marked approximate. */
    function waitFor(abbr, ts) {
      pending.push({ abbr, ts });
      start();
      try {
        navigator.geolocation.getCurrentPosition(onFix, onErr, { enableHighAccuracy: true, maximumAge: 10000, timeout: 25000 });
      } catch (e) { /* ignore */ }
      setTimeout(() => {
        const still = pending.some((p) => p.ts === ts);
        pending = pending.filter((p) => p.ts !== ts);
        if (still) useLastKnown(abbr, ts);
      }, 30000);
    }
    function useLastKnown(abbr, ts) {
      if (!last || ts - last.t > 15 * 60000 || ts - last.t < -60000) return;
      const next = setFindLocation(state, abbr, ts, Object.assign({}, last, { approx: true, spd: null, hd: null }));
      if (next === state) return;
      state = next;
      const i = state.game.info[abbr];
      if (i) { i.locWhen = 'lastKnown'; i.locAgeS = Math.round((ts - last.t) / 1000); }
      commit();
      try { MapView.refresh(); } catch (e) { /* ignore */ }
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') stop();
      else if (wanted() && state.ui.locGranted) start();
    });

    return {
      start, stop, forFind, waitFor, wanted, supported,
      last: () => last,
      fresh,
      status: () => (!supported() ? 'unsupported' : !state.settings.location ? 'off' : denied ? 'denied'
        : state.ui.locGranted ? 'on' : state.ui.locAsked ? 'waiting' : 'notyet'),
      boot() {
        if (!wanted()) return;
        if (state.ui.locGranted) { start(); return; }
        try {
          navigator.permissions.query({ name: 'geolocation' }).then((p) => {
            if (p.state === 'granted') { state.ui.locAsked = true; start(); }
          }).catch(() => {});
        } catch (e) { /* no Permissions API */ }
      },
    };
  })();

  /* ---------- Filling route gaps along roads ----------
   * Uses the free OSRM route server run by FOSSGIS e.V. Their rules: at most one request per second,
   * light personal use, show where the data comes from, and an email address on the website. */
  const ROUTE_SERVER = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
  const CONTACT_EMAIL = 'johnsitzman@gmail.com';

  const GapFill = (function () {
    let busy = false, timer = null, lastReq = 0;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    async function request(gap) {
      const since = Date.now() - lastReq;
      if (since < 1100) await wait(1100 - since);
      lastReq = Date.now();
      const c = (p) => p.lon.toFixed(5) + ',' + p.lat.toFixed(5);
      const url = ROUTE_SERVER + c(gap.a) + ';' + c(gap.b) + '?overview=full&geometries=polyline6&steps=false&generate_hints=false';
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const to = setTimeout(() => ctl && ctl.abort(), 20000);
      try {
        const r = await fetch(url, { credentials: 'omit', signal: ctl ? ctl.signal : undefined });
        if (r.status === 400 || r.status === 404) return { code: 'NoRoute' };
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
      } finally { clearTimeout(to); }
    }
    async function run() {
      timer = null;
      if (busy || !state.settings.roadFill || !navigator.onLine) return;
      busy = true;
      let errors = 0, done = 0;
      try {
        while (done < 20 && errors < 3) {
          const id = state.game.id;
          const now = Date.now();
          const fills = state.game.fills || {};
          const gap = findGaps(state.game).find((x) => { const f = fills[x.key]; return !f || (f.fail && !f.bad && now - f.fail > 6 * 36e5); });
          if (!gap) break;
          done++;
          let res = null, err = false;
          try { res = await request(gap); } catch (e) { err = true; errors++; }
          if (err && !navigator.onLine) break;
          const g = gameById(state, id);
          if (!g) break;
          if (!g.fills) g.fills = {};
          if (res && res.code === 'Ok' && res.routes && res.routes[0]) g.fills[gap.key] = makeFill(gap, res.routes[0]) || { fail: now, bad: true };
          else if (res && res.code) g.fills[gap.key] = { fail: now, bad: true };
          else g.fills[gap.key] = { fail: now, bad: false };
          saveSoon();
          if (g === state.game) { MapView.refreshRoute(); MapView.refresh(); }
        }
      } finally { busy = false; }
    }
    function soon(ms) {
      if (timer) return;
      timer = setTimeout(run, ms == null ? 6000 : ms);
    }
    root.addEventListener('online', () => soon(2000));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(5000); });
    return { run, soon, busy: () => busy };
  })();

  /* ---------- Keep the screen on while driving ----------
   * iPhone stops web apps (and their location) when the screen locks, so a mounted, plugged-in phone
   * with the screen kept on records the whole route. */
  const Awake = (function () {
    let lock = null, pending = false;
    const supported = () => !!(navigator.wakeLock && navigator.wakeLock.request);
    const wanted = () => state.settings.keepAwake && !state.game.endedAt;
    async function acquire() {
      if (lock || pending || !supported() || document.visibilityState !== 'visible') return;
      pending = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { lock = null; update(); });
      } catch (e) { lock = null; }
      pending = false;
      if (!wanted() && lock) release();
      update();
    }
    function release() {
      if (lock) { const l = lock; lock = null; l.release().catch(() => {}); }
      update();
    }
    function update() { docEl.classList.toggle('screen-awake', !!lock); }
    function sync() { if (wanted()) acquire(); else release(); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
    return { sync, supported, active: () => !!lock };
  })();

  async function toggleKeepAwake() {
    state.settings.keepAwake = !state.settings.keepAwake;
    commit();
    if (!state.settings.keepAwake) return;
    if (!Awake.supported()) {
      showAlert({
        title: 'Not Available on This iPhone',
        message: 'This version of iOS can’t keep the screen on for web apps. Instead, open Settings › Display & Brightness › Auto-Lock and choose Never while you drive (remember to change it back).',
        buttons: [{ label: 'OK', style: 'cancel' }],
      });
      return;
    }
    if (!state.ui.awakeTold) {
      state.ui.awakeTold = true;
      saveQuiet();
      showAlert({
        title: 'Screen Stays On',
        message: 'While this app is open, your iPhone won’t lock, so your route keeps recording. Keep it plugged in. It turns off by itself when you finish the trip.',
        buttons: [{ label: 'OK', style: 'cancel' }],
      });
    }
  }

  /** Asked once (first launch of this version): explain, then let iOS ask for permission. */
  async function askLocationOnce() {
    if (state.ui.locAsked || !Loc.supported() || !state.settings.location) return;
    state.ui.locAsked = true;
    saveQuiet();
    const r = await showAlert({
      title: 'New: Trip Map',
      message: 'Save your location with each plate you find to see them all on a map, and get a trip recap at the end. Your location stays on this phone.',
      buttons: [{ label: 'Not Now', style: 'cancel', value: false }, { label: 'Turn On', style: 'preferred', value: true }],
    });
    if (r.value) {
      Loc.start();
    } else {
      state.settings.location = false;
      saveQuiet();
      toast({ text: 'You can turn it on anytime in More › Settings.', duration: 3500 });
    }
  }

  /* ---------- Formatting for places ---------- */

  const units = () => state.settings.units;
  const regionName = (code) => (PLATE_BY_ABBR[code] ? PLATE_BY_ABBR[code].name : Geo.regionName(code));
  const dist = (km) => formatDistance(km, units());

  const placeCache = new Map();
  function placeOf(loc) {
    if (!loc) return null;
    const key = loc.lat + ',' + loc.lon;
    if (placeCache.has(key)) return placeCache.get(key);
    let out = null;
    if (Geo.ready()) {
      const c = Geo.nearestCity(loc.lon, loc.lat);
      const where = Geo.regionNear(loc.lon, loc.lat);
      out = { city: c, where };
    }
    placeCache.set(key, out);
    return out;
  }
  /** "Savannah, GA", "near Macon, GA" or "40 mi from Macon, GA". */
  function placeLabel(loc, short) {
    const p = placeOf(loc);
    if (!p || !p.city) return loc ? fmtCoord(loc) : '';
    const c = p.city;
    const name = c.name + ', ' + c.region;
    if (c.km < 4) return name;
    if (c.km < 40) return (short ? '' : 'near ') + name;
    return short ? (p.where ? regionName(p.where) : name) : dist(c.km) + ' from ' + name;
  }
  function fmtCoord(l) {
    return Math.abs(l.lat).toFixed(4) + '° ' + (l.lat >= 0 ? 'N' : 'S') + ', ' + Math.abs(l.lon).toFixed(4) + '° ' + (l.lon >= 0 ? 'E' : 'W');
  }
  function fmtWhenShort(ts) {
    const d = new Date(ts), now = new Date();
    const day = d.toDateString() === now.toDateString() ? 'Today' : d.toDateString() === new Date(now.getTime() - 864e5).toDateString() ? 'Yesterday'
      : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return day + ' ' + formatTime(ts);
  }
  function fmtWhenLong(ts) {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) + ' at ' + formatTime(ts);
  }
  function fmtDateRange(a, b) {
    if (!a) return 'Not started yet';
    const o = { month: 'short', day: 'numeric' };
    const da = new Date(a), db = new Date(b || a);
    const y = (d) => (d.getFullYear() !== new Date().getFullYear() ? ', ' + d.getFullYear() : '');
    if (sameDay(a, b || a)) return da.toLocaleDateString(undefined, o) + y(da);
    return da.toLocaleDateString(undefined, o) + ' – ' + db.toLocaleDateString(undefined, o) + y(db);
  }
  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const plateName = (a) => (PLATE_BY_ABBR[a] ? PLATE_BY_ABBR[a].name : a);

  /* ---------- Maps (drawn from the built-in map data, so they work with no signal) ---------- */

  const MAP_FRAMES = () => {
    const pad = (b, p) => [b[0] - p, b[1] - p, b[2] + p, b[3] + p];
    return [pad(Geo.boxOf('AK'), 8), pad(Geo.boxOf('HI'), 8)];
  };
  let baseMapCache = null;
  /** SVG markup for the land, lakes and inset frames. found: Set of plate codes to tint. */
  function baseMapSVG(found) {
    if (!Geo.ready()) return '';
    if (!baseMapCache) {
      const parts = { other: [], insets: [], frames: '', lakes: '' };
      Geo.regions().forEach((r) => {
        const d = Geo.pathFor(r.code);
        const cls = PLATE_BY_ABBR[r.code] ? 'land plate' : r.kind === 'MX' ? 'land mx' : 'land ca';
        (r.code === 'AK' || r.code === 'HI' ? parts.insets : parts.other).push({ code: r.code, d, cls });
      });
      parts.frames = MAP_FRAMES().map((b) =>
        '<rect class="inset-frame" x="' + b[0].toFixed(1) + '" y="' + b[1].toFixed(1) + '" width="' + (b[2] - b[0]).toFixed(1) + '" height="' + (b[3] - b[1]).toFixed(1) + '" rx="6"/>').join('');
      parts.lakes = '<path class="lake" d="' + Geo.lakePaths().join('') + '"/>';
      baseMapCache = parts;
    }
    const P = baseMapCache;
    const path = (r) => '<path class="' + r.cls + (found && found.has(r.code) ? ' found' : '') + '" data-code="' + r.code + '" d="' + r.d + '"/>';
    return P.other.map(path).join('') + P.lakes + P.frames + P.insets.map(path).join('');
  }

  /** World bounds of everything worth showing for a game: finds and route, or the US + Canada plates. */
  function interestBounds(recap) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    if (recap) {
      recap.finds.forEach((f) => { if (f.loc) add(...Geo.project(f.loc.lon, f.loc.lat)); });
      recap.route.forEach((p) => add(...Geo.project(p.lon, p.lat)));
    }
    if (x0 === Infinity) return defaultBounds();
    const minSpan = 70; // about 450 km, so a single find shows its surroundings
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const w = Math.max(minSpan, x1 - x0), h = Math.max(minSpan, y1 - y0);
    return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  }
  let defaultBoundsCache = null;
  function defaultBounds() {
    if (defaultBoundsCache) return defaultBoundsCache;
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    // The US (with the Alaska and Hawaii insets) plus southern Ontario and Québec.
    PLATES.filter((p) => p.country === 'US').forEach((p) => {
      const r = Geo.boxOf(p.abbr);
      if (!r) return;
      b = [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])];
    });
    b[1] -= (b[3] - b[1]) * 0.12; // a little of Canada above the border
    defaultBoundsCache = b;
    return b;
  }

  /** Path data for the route, broken where the GPS jumped. */
  function routePath(route) {
    let d = '', prev = null;
    route.forEach((p) => {
      const [x, y] = Geo.project(p.lon, p.lat);
      let jump = !prev;
      if (prev) {
        const km = distanceKm(prev.lon, prev.lat, p.lon, p.lat);
        const h = Math.max(1 / 60, (p.t - prev.t) / 36e5);
        if ((km > 5 && km / h > 250) || km > 400) jump = true;
      }
      d += (jump ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
      prev = p;
    });
    return d;
  }

  /** A small static map (recap, detail pages). Tapping it opens the full map. */
  function miniMapHTML(game, recap, opts) {
    if (!Geo.ready()) return '';
    opts = opts || {};
    let b;
    if (opts.focus) {
      const [x, y] = Geo.project(opts.focus.lon, opts.focus.lat);
      b = [x - 85, y - 55, x + 85, y + 55];
    } else {
      b = interestBounds(recap);
    }
    const w = b[2] - b[0], h = b[3] - b[1];
    const aspect = opts.focus ? 80 / 52 : 16 / 10;
    let vw = w * 1.15, vh = h * 1.15;
    if (vw / vh > aspect) vh = vw / aspect; else vw = vh * aspect;
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    const vb = [cx - vw / 2, cy - vh / 2, vw, vh].map((v) => v.toFixed(1)).join(' ');
    const sc = vw / 340; // keep marks a steady size whatever the zoom
    const found = new Set(Object.keys(game.found));
    let pins = '', top = '';
    recap.finds.forEach((f) => {
      if (!f.loc) return;
      const [x, y] = Geo.project(f.loc.lon, f.loc.lat);
      const hl = opts.focus && f.abbr === opts.abbr;
      const c = '<circle class="mini-pin' + (hl ? ' hl' : '') + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + ((hl ? 6 : 4) * sc).toFixed(2) + '" stroke-width="' + (1.5 * sc).toFixed(2) + '"/>';
      if (hl) top = c; else pins += c;
    });
    pins += top; // the highlighted pin goes on top
    // State names for context, and the town by the highlighted pin.
    let labels = '';
    if (opts.focus) {
      const x0 = cx - vw / 2, y0 = cy - vh / 2;
      PLATES.forEach((q) => {
        const c = Geo.centroid(q.abbr);
        if (!c) return;
        const [x, y] = Geo.project(c[0], c[1]);
        if (x < x0 + 16 * sc || x > x0 + vw - 16 * sc || y < y0 + 12 * sc || y > y0 + vh - 12 * sc) return;
        labels += '<text class="mini-state" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + (12 * sc).toFixed(2) + '">' + q.abbr + '</text>';
      });
      const pl = placeOf(opts.focus);
      if (pl && pl.city) {
        const [x, y] = Geo.project(opts.focus.lon, opts.focus.lat);
        labels += '<text class="mini-town" x="' + (x + 10 * sc).toFixed(1) + '" y="' + (y + 4.5 * sc).toFixed(1) + '" font-size="' + (14 * sc).toFixed(2) + '" stroke-width="' + (3.5 * sc).toFixed(2) + '">' + esc(pl.city.name) + '</text>';
      }
    }
    return '<button type="button" class="mini-map" data-action="openMap"' + (opts.abbr ? ' data-abbr="' + opts.abbr + '"' : '') + ' aria-label="Open the trip map">' +
      '<svg viewBox="' + vb + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
        '<rect class="map-sea" x="-3000" y="-3000" width="6000" height="6000"/>' +
        baseMapSVG(found) +
        (recap.route.length > 1 ? '<path class="route" d="' + routePath(recap.route) + '" stroke-width="' + (2 * sc).toFixed(2) + '"/>' : '') +
        (labels ? labels.split('<text class="mini-town"')[0] : '') +
        pins +
        (labels.includes('mini-town') ? '<text class="mini-town"' + labels.split('<text class="mini-town"')[1] : '') +
      '</svg>' +
      '<span class="mini-map-label">' + ICON.map + 'Open Map</span>' +
      '</button>';
  }

  const SvgMap = (function () {
    const layer = $('mapLayer');
    const svg = $('mapSvg');
    const world = $('mapWorld');
    const routeEl = $('mapRoute');
    const overlay = $('mapOverlay');
    const card = $('mapCard');
    const chip = $('mapChip');
    let gameId = null, game = null, recap = null, located = [];
    let view = { k: 1, x: 0, y: 0 };
    let W = 0, H = 0, kMin = 0.2, kMax = 80;
    let selected = -1;
    let built = false, drawQueued = false, anim = null;
    let expanded = false;

    const isOpen = () => !layer.hidden && !layer.classList.contains('gl');

    function size() {
      const r = svg.getBoundingClientRect();
      W = r.width || root.innerWidth;
      H = r.height || root.innerHeight;
    }
    const insets = () => {
      const cs = getComputedStyle(layer);
      return {
        top: parseFloat(cs.getPropertyValue('--map-top')) || 100,
        bottom: (card.hidden ? 40 : card.offsetHeight + 24),
      };
    };
    function fitTo(b, animate) {
      size();
      const ins = insets();
      const pad = 28;
      const aw = W - pad * 2, ah = H - ins.top - ins.bottom - pad;
      const k = Math.min(kMax, Math.max(0.05, Math.min(aw / (b[2] - b[0]), ah / (b[3] - b[1]))));
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      const target = { k, x: W / 2 - cx * k, y: ins.top + ah / 2 + pad / 2 - cy * k };
      kMin = Math.min(k, Math.min(W / 1400, H / 1000));
      setView(target, animate);
    }
    function setView(v, animate) {
      cancelAnimationFrame(anim);
      if (!animate || reduceMotion()) { view = v; draw(); return; }
      const from = Object.assign({}, view);
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 320);
        const e = 1 - Math.pow(1 - p, 3);
        // Interpolate zoom geometrically so it feels even.
        const k = from.k * Math.pow(v.k / from.k, e);
        const fx = (W / 2 - from.x) / from.k, fy = (H / 2 - from.y) / from.k;
        const tx = (W / 2 - v.x) / v.k, ty = (H / 2 - v.y) / v.k;
        const cx = fx + (tx - fx) * e, cy = fy + (ty - fy) * e;
        view = { k, x: W / 2 - cx * k, y: H / 2 - cy * k };
        draw();
        if (p < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    function zoomAt(factor, sx, sy, animate) {
      const k = Math.min(kMax, Math.max(kMin, view.k * factor));
      const f = k / view.k;
      setView({ k, x: sx - (sx - view.x) * f, y: sy - (sy - view.y) * f }, animate);
    }
    function draw() {
      if (drawQueued) return;
      drawQueued = true;
      requestAnimationFrame(() => { drawQueued = false; drawNow(); });
    }

    let clusters = [];
    function drawNow() {
      world.setAttribute('transform', 'translate(' + view.x.toFixed(2) + ' ' + view.y.toFixed(2) + ') scale(' + view.k.toFixed(5) + ')');
      const sx = (wx) => wx * view.k + view.x, sy = (wy) => wy * view.k + view.y;
      let html = '';

      // City names, more as you zoom in.
      const maxRank = view.k < 0.9 ? 1 : view.k < 1.6 ? 2 : view.k < 3 ? 4 : view.k < 6 ? 6 : view.k < 12 ? 8 : 10;
      const taken = [];
      let labels = 0;
      for (const c of Geo.cities()) {
        if (c.rank > maxRank || labels > 70) continue;
        const [wx, wy] = Geo.project(c.lon, c.lat);
        const x = sx(wx), y = sy(wy);
        if (x < -20 || x > W + 20 || y < 60 || y > H) continue;
        const w = c.name.length * 6.4 + 10;
        if (taken.some((t) => x < t[2] && x + w > t[0] && y - 8 < t[3] && y + 8 > t[1])) continue;
        taken.push([x - 4, y - 8, x + w, y + 8]);
        labels++;
        html += '<g class="city" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"><circle r="2.6"/><text x="6" y="4">' + esc(c.name) + '</text></g>';
      }

      // Pins, grouped when they'd overlap.
      clusters = [];
      located.forEach((f, i) => {
        const x = sx(f.wx), y = sy(f.wy);
        const near = clusters.find((c) => Math.abs(c.x - x) < 26 && Math.abs(c.y - y) < 26);
        if (near) near.items.push(i); else clusters.push({ x, y, items: [i] });
      });
      clusters.forEach((c) => {
        const sel = c.items.includes(selected);
        const multi = c.items.length > 1;
        const f = located[sel ? selected : c.items[c.items.length - 1]];
        html += '<g class="pin' + (sel ? ' selected' : '') + (multi ? ' multi' : '') + '" transform="translate(' + c.x.toFixed(1) + ' ' + c.y.toFixed(1) + ')">' +
          '<path d="M0 0c-2-6-11-10-11-18a11 11 0 0122 0c0 8-9 12-11 18z"/>' +
          '<text y="-14.5">' + (multi && !sel ? c.items.length : f.abbr) + '</text>' +
          '</g>';
      });
      const g0 = gameById(state, gameId);
      [['from', 'end-start'], ['to', 'end-dest']].forEach(([k, cls]) => {
        const pl = g0 && g0[k];
        if (!pl) return;
        const [wx, wy] = Geo.project(pl.lon, pl.lat);
        html += '<g class="end-mark ' + cls + '" transform="translate(' + sx(wx).toFixed(1) + ' ' + sy(wy).toFixed(1) + ')"><circle r="10"/>' +
          (k === 'from' ? '<path d="M-5 0.5L0 -4.5l5 5V5H-5z"/>' : '<path d="M-3.5 5.5V-5.5M-3.5 -5.5h7l-1.5 3 1.5 3h-7"/>') + '</g>';
      });
      const me = gameId === state.game.id && Loc.fresh();
      if (me) {
        const [wx, wy] = Geo.project(me.lon, me.lat);
        html += '<g class="me" transform="translate(' + sx(wx).toFixed(1) + ' ' + sy(wy).toFixed(1) + ')"><circle r="14" class="halo"/><circle r="6.5"/></g>';
      }
      overlay.innerHTML = html;
    }

    function load(id) {
      game = gameById(state, id);
      if (!game) return false;
      gameId = id;
      recap = computeRecap(game, Date.now());
      located = recap.finds.filter((f) => f.loc).map((f) => {
        const [wx, wy] = Geo.project(f.loc.lon, f.loc.lat);
        return Object.assign({ wx, wy }, f);
      });
      const found = new Set(Object.keys(game.found));
      world.querySelectorAll('path.plate').forEach((p) => p.classList.toggle('found', found.has(p.dataset.code)));
      routeEl.setAttribute('d', recap.route.length > 1 ? routePath(recap.route) : '');
      $('mapTitle').textContent = game.name || (id === state.game.id ? 'Trip Map' : 'Saved Game');
      const missing = recap.found - located.length;
      chip.textContent = recap.found === 0 ? 'Plates you find will appear here'
        : located.length === 0 ? 'No locations saved yet'
          : missing ? missing + ' without a location' : '';
      chip.hidden = !chip.textContent;
      $('mapLocate').hidden = !(id === state.game.id && Loc.supported());
      return true;
    }

    function open(opts) {
      opts = opts || {};
      if (!Geo.ready()) { toast({ text: 'The map could not be loaded.' }); return; }
      if (!built) {
        world.insertAdjacentHTML('afterbegin', '<rect class="map-sea" x="-20000" y="-20000" width="40000" height="40000"/>' + baseMapSVG(new Set()));
        built = true;
      }
      if (!load(opts.gameId || state.game.id)) return;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      layer.hidden = false;
      docEl.classList.add('map-open');
      requestAnimationFrame(() => layer.classList.add('open'));
      selected = -1;
      expanded = false;
      card.hidden = true;
      const i = opts.abbr ? located.findIndex((f) => f.abbr === opts.abbr) : -1;
      requestAnimationFrame(() => {
        if (i >= 0) {
          select(i, false);
          size();
          const f = located[i];
          const k = Math.max(view.k, 6);
          const ins = insets();
          setView({ k, x: W / 2 - f.wx * k, y: ins.top + (H - ins.top - ins.bottom) / 2 - f.wy * k }, false);
        } else {
          fitTo(interestBounds(recap), false);
        }
      });
      $('mapDone').focus({ preventScroll: true });
    }
    function close() {
      if (layer.hidden) return;
      layer.classList.remove('open');
      docEl.classList.remove('map-open');
      setTimeout(() => { layer.hidden = true; card.hidden = true; }, reduceMotion() ? 0 : 280);
      Tabs.mapClosed();
    }

    function cardHTML(f) {
      const p = PLATE_BY_ABBR[f.abbr];
      const n = located.indexOf(f);
      return '<div class="map-card-head">' +
          badge(p.abbr, 'big') +
          '<div class="map-card-title"><strong>' + esc(p.name) + '</strong><span>#' + f.n + ' · ' + esc(formatFoundTime(f.ts, Date.now())) + '</span></div>' +
          '<button type="button" class="map-card-close" data-map="deselect" aria-label="Close">' + ICON.close + '</button>' +
        '</div>' +
        '<div class="map-card-body">' + findFacts(game, recap, f, { extras: true }) + '</div>' +
        '<div class="map-card-foot">' +
          '<button type="button" class="pill" data-map="prev" aria-label="Previous plate"' + (n <= 0 ? ' disabled' : '') + '>' + ICON.chevronLeft + '</button>' +
          '<button type="button" class="pill wide" data-map="details">Details</button>' +
          '<button type="button" class="pill" data-map="next" aria-label="Next plate"' + (n >= located.length - 1 ? ' disabled' : '') + '>' + ICON.chevronRight + '</button>' +
        '</div>';
    }
    function select(i, pan) {
      selected = i;
      if (i < 0) { card.hidden = true; draw(); return; }
      const f = located[i];
      card.innerHTML = cardHTML(f);
      card.classList.toggle('expanded', expanded);
      card.hidden = false;
      draw();
      if (pan) {
        size();
        const ins = insets();
        const x = f.wx * view.k + view.x, y = f.wy * view.k + view.y;
        if (x < 40 || x > W - 40 || y < ins.top + 30 || y > H - ins.bottom - 10) {
          setView({ k: view.k, x: W / 2 - f.wx * view.k, y: ins.top + (H - ins.top - ins.bottom) / 2 - f.wy * view.k }, true);
        }
      }
    }

    card.addEventListener('click', (e) => {
      if (!isOpen()) return;
      const b = e.target.closest('[data-map]');
      if (!b) return;
      const a = b.dataset.map;
      if (a === 'deselect') select(-1);
      if (a === 'prev' && selected > 0) select(selected - 1, true);
      if (a === 'next' && selected < located.length - 1) select(selected + 1, true);
      if (a === 'more') { expanded = !expanded; select(selected, false); }
      if (a === 'details') { const f = located[selected]; if (!Tabs.inMap()) close(); openDetail(gameId, f.abbr); }
    });

    // ----- Touch: pan, pinch, tap, double-tap -----
    const ptrs = new Map();
    let gesture = null, lastTap = null;
    svg.addEventListener('pointerdown', (e) => {
      svg.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      cancelAnimationFrame(anim);
      if (ptrs.size === 1) gesture = { start: performance.now(), sx: e.clientX, sy: e.clientY, moved: 0, multi: false };
      else if (gesture) gesture.multi = true;
    });
    svg.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const before = [...ptrs.values()].map((q) => ({ x: q.x, y: q.y }));
      p.x = e.clientX; p.y = e.clientY;
      const after = [...ptrs.values()];
      const rect = svg.getBoundingClientRect();
      if (after.length === 1) {
        const dx = after[0].x - before[0].x, dy = after[0].y - before[0].y;
        view = { k: view.k, x: view.x + dx, y: view.y + dy };
        if (gesture) gesture.moved += Math.abs(dx) + Math.abs(dy);
      } else if (after.length >= 2) {
        const mid = (a) => ({ x: (a[0].x + a[1].x) / 2 - rect.left, y: (a[0].y + a[1].y) / 2 - rect.top });
        const d = (a) => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
        const m0 = mid(before), m1 = mid(after);
        const k = Math.min(kMax, Math.max(kMin, view.k * d(after) / d(before)));
        const f = k / view.k;
        view = { k, x: m1.x - (m0.x - view.x) * f, y: m1.y - (m0.y - view.y) * f };
        if (gesture) gesture.moved += 10;
      }
      draw();
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size || !gesture) return;
      const g = gesture;
      gesture = null;
      if (g.multi || g.moved > 10 || performance.now() - g.start > 500) return;
      const rect = svg.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      const now = performance.now();
      if (lastTap && now - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) {
        lastTap = null;
        zoomAt(2.2, x, y, true);
        return;
      }
      lastTap = { t: now, x, y };
      onTap(x, y);
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); gesture = null; });
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.002), e.clientX - rect.left, e.clientY - rect.top, false);
    }, { passive: false });

    function onTap(x, y) {
      let best = null, bd = 30 * 30;
      clusters.forEach((c) => {
        const d = (c.x - x) ** 2 + (c.y - 14 - y) ** 2; // pins point down; their head sits above the spot
        if (d < bd) { bd = d; best = c; }
      });
      if (!best) { if (selected >= 0) select(-1); return; }
      if (best.items.length > 1 && !best.items.includes(selected)) {
        // A group of pins: zoom in to split it up, or show the first if they're all in one spot.
        const pts = best.items.map((i) => located[i]);
        const spread = Math.max(...pts.map((p) => p.wx)) - Math.min(...pts.map((p) => p.wx)) + Math.max(...pts.map((p) => p.wy)) - Math.min(...pts.map((p) => p.wy));
        if (spread * view.k > 2 && view.k < kMax) { zoomAt(Math.min(4, 40 / (spread * view.k) + 1.5), best.x, best.y, true); return; }
        select(best.items[0], false);
        return;
      }
      const i = best.items.includes(selected) ? best.items[(best.items.indexOf(selected) + 1) % best.items.length] : best.items[0];
      select(i, false);
    }

    $('mapDone').addEventListener('click', () => { if (isOpen()) close(); });
    $('mapFit').addEventListener('click', () => { if (isOpen()) fitTo(interestBounds(recap), true); });
    $('mapLocate').addEventListener('click', () => {
      if (!isOpen()) return;
      const me = Loc.fresh();
      if (me) {
        size();
        const [wx, wy] = Geo.project(me.lon, me.lat);
        const k = Math.max(view.k, 8);
        setView({ k, x: W / 2 - wx * k, y: H / 2 - wy * k }, true);
        return;
      }
      if (!state.settings.location) { toast({ text: 'Location is off. Turn it on in More › Settings.', duration: 4000 }); return; }
      state.ui.locAsked = true;
      Loc.start();
      toast({ text: 'Finding your location…', duration: 2500 });
      pendingLocate = true;
    });
    let pendingLocate = false;
    chip.addEventListener('click', () => {
      if (!isOpen()) return;
      const missing = recap.found - located.length;
      if (!missing) return;
      const list = recap.finds.filter((f) => !f.loc).map((f) => plateName(f.abbr));
      showAlert({
        title: missing + ' without a location',
        message: list.join(', ') + '\n\nThese were found before location was turned on, or the phone couldn’t get a GPS fix in time.',
        buttons: [{ label: 'OK', style: 'cancel' }],
      });
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen() && alertLayer.hidden && !Sheet.isOpen()) close(); });
    root.addEventListener('resize', () => { if (isOpen()) { size(); draw(); } });

    return {
      open, close, isOpen,
      refresh() { if (isOpen() && load(gameId)) { if (selected >= located.length) selected = -1; if (selected >= 0) select(selected, false); draw(); } },
      refreshRoute() { if (isOpen() && gameId === state.game.id) { recap = computeRecap(state.game, Date.now()); routeEl.setAttribute('d', recap.route.length > 1 ? routePath(recap.route) : ''); } },
      onFix(l) {
        if (!isOpen()) return;
        if (pendingLocate) {
          pendingLocate = false;
          size();
          const [wx, wy] = Geo.project(l.lon, l.lat);
          const k = Math.max(view.k, 8);
          setView({ k, x: W / 2 - wx * k, y: H / 2 - wy * k }, true);
        } else draw();
      },
      view: () => Object.assign({}, view),
    };
  })();

  /* ---------- Street map (MapLibre + OpenFreeMap vector tiles, USGS aerial photos) ----------
   * A full street map with 3D buildings and satellite view. The map library is part of the
   * app (works offline); map tiles come from OpenFreeMap while online, from saved areas when
   * offline, and the built-in outline map fills in anywhere else. */

  const OFM_STYLE = { light: 'https://tiles.openfreemap.org/styles/liberty', dark: 'https://tiles.openfreemap.org/styles/dark' };
  const SAT_TILES = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}';
  const SAT_ATTRIB = 'Aerial photos: <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map" target="_blank" rel="noopener">USGS The National Map</a>';

  const isDark = () => docEl.dataset.theme === 'dark' ||
    (docEl.dataset.theme !== 'light' && root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches);

  let mlPromise = null;
  function loadMapLibre() {
    if (!mlPromise) {
      mlPromise = import('./maplibre-gl.mjs').then((m) => {
        if (!m || !m.Map) throw new Error('Map library missing');
        if (!document.getElementById('mlcss')) {
          const l = document.createElement('link');
          l.id = 'mlcss'; l.rel = 'stylesheet'; l.href = 'maplibre-gl.css';
          document.head.appendChild(l);
        }
        return m;
      }).catch((e) => { mlPromise = null; throw e; });
    }
    return mlPromise;
  }
  function webglOK() {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }

  /** Pin pictures for the map, drawn once per plate. */
  function pinImage(text, color) {
    const r = 2, w = 36 * r, h = 46 * r;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.scale(r, r);
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 4; x.shadowOffsetY = 1.5;
    x.beginPath();
    x.moveTo(18, 44);
    x.bezierCurveTo(15, 36, 4, 30, 4, 18);
    x.arc(18, 18, 14, Math.PI, 0);
    x.bezierCurveTo(32, 30, 21, 36, 18, 44);
    x.closePath();
    x.fillStyle = color; x.fill();
    x.shadowColor = 'transparent';
    x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#fff';
    x.font = '800 11.5px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 18, 18.5);
    return { width: w, height: h, data: x.getImageData(0, 0, w, h).data };
  }

  const GLMap = (function () {
    const layer = $('mapLayer');
    const holder = $('glMap');
    const card = $('mapCard');
    const chip = $('mapChip');
    let ml = null, map = null, ready = false, styleKind = null;
    let gameId = null, game = null, recap = null, located = [];
    let selected = -1, expanded = false;
    let satellite = false, threeD = false;
    let meMarker = null, carMarker = null;
    let failed = false;

    const isOpen = () => !layer.hidden && layer.classList.contains('gl');

    function padding() {
      const top = (parseFloat(getComputedStyle(docEl).getPropertyValue('--safe-t')) || 0) + 110;
      const tab = docEl.classList.contains('tab-map') ? $('dock').offsetHeight + ($('mapSummary').hidden ? 0 : $('mapSummary').offsetHeight + 10) : 0;
      const bottom = (card.hidden ? 40 : card.offsetHeight + 30) + ($('playBar').hidden ? 0 : $('playBar').offsetHeight + 10) + tab;
      return { top, bottom, left: 40, right: 70 };
    }

    // ----- data for the map -----
    /** The route as two sets of lines: recorded (solid) and filled in along roads (dotted). */
    function routeGeo() {
      const real = [], est = [];
      let cur = null, curEst = false, prev = null;
      const flush = () => { if (cur && cur.length > 1) (curEst ? est : real).push(cur); cur = null; };
      recap.route.forEach((p) => {
        if (prev) {
          const km = distanceKm(prev.lon, prev.lat, p.lon, p.lat);
          const h = Math.max(1 / 60, (p.t - prev.t) / 36e5);
          if ((km > 5 && km / h > 250) || km > 400) { flush(); prev = p; return; }
          const e = !!(p.est || prev.est);
          if (!cur || e !== curEst) { flush(); cur = [[prev.lon, prev.lat]]; curEst = e; }
          cur.push([p.lon, p.lat]);
        }
        prev = p;
      });
      flush();
      const line = (coords, e) => ({ type: 'Feature', properties: { est: e }, geometry: { type: 'MultiLineString', coordinates: coords } });
      return { type: 'FeatureCollection', features: [line(real, false), line(est, true)] };
    }
    const hasFills = () => Object.values(game.fills || {}).some((f) => f.p);
    const ROUTE_ATTRIB = 'Road routes: <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS OSRM</a>, <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">report a map error</a>';
    function findsGeo(maxTs) {
      return {
        type: 'FeatureCollection',
        features: located.filter((f) => maxTs == null || f.ts <= maxTs).map((f, i) => ({
          type: 'Feature', id: i,
          properties: { abbr: f.abbr, n: f.n, ts: f.ts, idx: located.indexOf(f) },
          geometry: { type: 'Point', coordinates: [f.loc.lon, f.loc.lat] },
        })),
      };
    }
    function stopsGeo() {
      const a = analyzeTrip(game);
      return {
        type: 'FeatureCollection',
        features: a.stops.map((s) => ({ type: 'Feature', properties: { kind: s.kind }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } })),
      };
    }
    let fallbackGeo = null;
    function outlineGeo() {
      if (fallbackGeo) return fallbackGeo;
      const features = [];
      Geo.regions().forEach((r) => {
        features.push({ type: 'Feature', properties: { code: r.code, kind: r.kind }, geometry: { type: 'Polygon', coordinates: r.rings.map((ring) => ring.concat([ring[0]])) } });
      });
      fallbackGeo = { type: 'FeatureCollection', features };
      return fallbackGeo;
    }

    // ----- style + layers -----
    function firstSymbolLayer() {
      const l = map.getStyle().layers.find((x) => x.type === 'symbol');
      return l ? l.id : undefined;
    }
    /** OpenFreeMap's dark style is very plain; recolour it to feel like a native dark map. */
    function tuneDark() {
      const set = (id, prop, v) => { if (map.getLayer(id)) map.setPaintProperty(id, prop, v); };
      const lay = (id, prop, v) => { if (map.getLayer(id)) map.setLayoutProperty(id, prop, v); };
      set('background', 'background-color', '#1c1d20');
      set('water', 'fill-color', '#16283b');
      set('waterway', 'line-color', '#1d3349');
      set('landuse_residential', 'fill-color', '#212226');
      set('landcover_wood', 'fill-color', '#1d2a22');
      set('landuse_park', 'fill-color', '#1f2d23');
      set('building', 'fill-color', '#2a2b30');
      set('highway_path', 'line-color', '#34353a');
      set('highway_minor', 'line-color', '#3a3b41');
      set('highway_major_casing', 'line-color', '#1c1d20');
      set('highway_major_inner', 'line-color', '#55565d');
      set('highway_major_subtle', 'line-color', '#4a4b52');
      set('highway_motorway_casing', 'line-color', '#1c1d20');
      set('highway_motorway_inner', 'line-color', '#a8834a');
      set('highway_motorway_subtle', 'line-color', '#7d6440');
      set('boundary_state', 'line-color', '#5a5b62');
      ['boundary_country_z0-4', 'boundary_country_z5-'].forEach((id) => set(id, 'line-color', '#6c6d75'));
      set('water_name', 'text-color', '#6f8fb0');
      set('water_name', 'text-halo-color', '#16283b');
      ['highway_name_other', 'highway_name_motorway'].forEach((id) => { set(id, 'text-color', '#a4a5ab'); set(id, 'text-halo-color', '#1c1d20'); lay(id, 'text-transform', 'none'); });
      ['place_other', 'place_suburb', 'place_village', 'place_town', 'place_city', 'place_city_large', 'place_state', 'place_country_other', 'place_country_minor', 'place_country_major'].forEach((id) => {
        set(id, 'text-color', /state|country/.test(id) ? '#8e8f96' : '#e4e4e8');
        set(id, 'text-halo-color', 'rgba(20,20,22,0.9)');
        set(id, 'text-halo-width', 1.4);
        if (!/state|country/.test(id)) lay(id, 'text-transform', 'none');
      });
    }
    function decorate() {
      const dark = styleKind === 'dark';
      if (dark) tuneDark();
      // Built-in outlines underneath, so the map is never blank where no tiles are saved (offline).
      if (!map.getSource('outline')) map.addSource('outline', { type: 'geojson', data: outlineGeo() });
      const bgIdx = map.getStyle().layers.findIndex((l) => l.type === 'background');
      const afterBg = map.getStyle().layers[bgIdx + 1] && map.getStyle().layers[bgIdx + 1].id;
      map.addLayer({ id: 'outline-sea', type: 'background', layout: { visibility: 'none' }, paint: { 'background-color': dark ? '#0d1b2a' : '#b9d6ef' } }, afterBg);
      map.addLayer({ id: 'outline-land', type: 'fill', source: 'outline', layout: { visibility: 'none' }, paint: { 'fill-color': dark ? '#2c2c2e' : '#f3f1ea' } }, afterBg);
      map.addLayer({ id: 'outline-line', type: 'line', source: 'outline', layout: { visibility: 'none' }, paint: { 'line-color': dark ? '#55555a' : '#b5ad9c', 'line-width': 1 } }, afterBg);
      // Found states, softly tinted.
      map.addLayer({
        id: 'found-states', type: 'fill', source: 'outline',
        filter: ['in', ['get', 'code'], ['literal', Object.keys(game.found)]],
        paint: { 'fill-color': '#34c759', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, dark ? 0.12 : 0.2, 8, dark ? 0.03 : 0.06, 10, 0] },
      }, firstSymbolLayer());

      // Satellite (USGS aerial photos) sits right above the background.
      map.addSource('sat', { type: 'raster', tiles: [SAT_TILES], tileSize: 256, maxzoom: 16, attribution: SAT_ATTRIB });
      map.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 150 } }, afterBg);

      // 3D buildings for the dark style too (Liberty already has them).
      if (dark && !map.getLayer('building-3d')) {
        map.addLayer({
          id: 'building-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14,
          paint: {
            'fill-extrusion-color': '#3a3a3e',
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.85,
          },
        });
      }

      const labels = firstSymbolLayer();
      map.addSource('route', Object.assign({ type: 'geojson', data: routeGeo() }, hasFills() ? { attribution: ROUTE_ATTRIB } : {}));
      map.addSource('route-play', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': dark ? '#001a33' : '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 5, 12, 10], 'line-opacity': 0.9 } }, labels);
      map.addLayer({ id: 'route-line', type: 'line', source: 'route', filter: ['!=', ['get', 'est'], true], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#12a594', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.6, 12, 5.5] } }, labels);
      map.addLayer({ id: 'route-est', type: 'line', source: 'route', filter: ['==', ['get', 'est'], true], layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': '#12a594', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.6, 12, 5.5], 'line-dasharray': [1.6, 1.2] } }, labels);
      map.addLayer({ id: 'route-play', type: 'line', source: 'route-play', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#5ac8fa', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 4, 12, 8] } }, labels);

      map.addSource('stops', { type: 'geojson', data: stopsGeo() });
      map.addLayer({ id: 'stops', type: 'circle', source: 'stops', minzoom: 6,
        paint: { 'circle-radius': 5.5, 'circle-color': ['match', ['get', 'kind'], 'overnight', '#7c5cf0', '#f47a32'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });

      map.addSource('finds', { type: 'geojson', data: findsGeo(), cluster: true, clusterRadius: 38, clusterMaxZoom: 12 });
      map.addLayer({ id: 'finds-cluster', type: 'circle', source: 'finds', filter: ['has', 'point_count'],
        paint: { 'circle-color': '#26215c', 'circle-radius': ['step', ['get', 'point_count'], 17, 5, 20, 15, 24], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } });
      map.addLayer({ id: 'finds-count', type: 'symbol', source: 'finds', filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 14, 'text-allow-overlap': true },
        paint: { 'text-color': '#ffffff' } });
      map.addLayer({ id: 'finds-pin', type: 'symbol', source: 'finds', filter: ['!', ['has', 'point_count']],
        layout: { 'icon-image': ['concat', 'pin-', ['get', 'abbr']], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'n'] } });
      map.addSource('sel', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'finds-sel', type: 'symbol', source: 'sel',
        layout: { 'icon-image': ['concat', 'pinsel-', ['get', 'abbr']], 'icon-anchor': 'bottom', 'icon-size': 1.22, 'icon-allow-overlap': true, 'icon-ignore-placement': true } });

      applySatellite();
      applyOffline();
    }
    function addPinImages() {
      PLATES.forEach((p) => {
        if (!map.hasImage('pin-' + p.abbr)) map.addImage('pin-' + p.abbr, pinImage(p.abbr, '#f2455a'), { pixelRatio: 2 });
        if (!map.hasImage('pinsel-' + p.abbr)) map.addImage('pinsel-' + p.abbr, pinImage(p.abbr, '#0e8f81'), { pixelRatio: 2 });
      });
    }
    // Missing sprite icons (rare): ignore quietly.
    function onMissingImage(e) {
      if (/^pin/.test(e.id)) return;
      if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    }

    function applySatellite() {
      if (!map || !map.getLayer('sat')) return;
      map.setLayoutProperty('sat', 'visibility', satellite ? 'visible' : 'none');
      // Satellite = photo + roads and names on top (like Google's hybrid view).
      map.getStyle().layers.forEach((l) => {
        if (['sat', 'outline-sea', 'outline-land', 'outline-line', 'found-states', 'route-casing', 'route-line', 'route-est', 'route-play', 'stops', 'finds-cluster', 'finds-count', 'finds-pin', 'finds-sel'].includes(l.id)) return;
        if (l.type === 'line' && /highway|road|bridge|tunnel|railway|aeroway|path|waterway|transit/.test(l.id)) {
          map.setLayoutProperty(l.id, 'visibility', satellite ? 'none' : 'visible');
          return;
        }
        if (l.type === 'fill' || l.type === 'fill-extrusion' || l.type === 'raster' || l.type === 'hillshade') {
          map.setLayoutProperty(l.id, 'visibility', satellite ? 'none' : (l.id === 'building-3d' && !threeD ? 'none' : 'visible'));
        }
      });
      if (map.getLayer('found-states')) map.setLayoutProperty('found-states', 'visibility', satellite ? 'none' : 'visible');
      $('glSat').classList.toggle('on', satellite);
      $('glSat').setAttribute('aria-pressed', String(satellite));
    }
    function apply3D(animate) {
      if (!map) return;
      if (map.getLayer('building-3d')) map.setLayoutProperty('building-3d', 'visibility', threeD && !satellite ? 'visible' : 'none');
      const target = threeD ? { pitch: 58, zoom: Math.max(map.getZoom(), 15.5), bearing: map.getBearing() || -20 } : { pitch: 0, bearing: 0 };
      map.easeTo(Object.assign({ duration: animate && !reduceMotion() ? 900 : 0 }, target));
      $('gl3d').classList.toggle('on', threeD);
      $('gl3d').setAttribute('aria-pressed', String(threeD));
    }
    let offline = !navigator.onLine;
    function applyOffline() {
      if (!map || !map.getLayer('outline-land')) return;
      // Offline: the outline map shows through wherever no saved tiles exist.
      ['outline-sea', 'outline-land', 'outline-line'].forEach((id) => map.setLayoutProperty(id, 'visibility', offline ? 'visible' : 'none'));
    }
    const netChange = (off) => { offline = off; if (!off) failed = false; if (map && desiredOffMax() !== offMax) applyStyle(); else applyOffline(); };
    root.addEventListener('online', () => netChange(false));
    root.addEventListener('offline', () => netChange(true));

    function wantedStyle() { return isDark() ? 'dark' : 'light'; }
    function setStyleKind(kind) {
      styleKind = kind;
      applyStyle();
    }

    /* Offline, map tiles come only from saved areas. States are saved down to zoom 10, so the map is told
     * that's as detailed as it gets, and stretches those tiles when you zoom in instead of going blank.
     * Inside a saved "around me" area it uses the full street detail (zoom 14). */
    let offMax = null;
    function desiredOffMax() {
      if (!offline) return null;
      const c = map && map.getCenter();
      const around = loadOffline().areas.filter((a) => a.kind === 'around' && (a.done || a.next));
      if (c && around.some((a) => distanceKm(a.center[0], a.center[1], c.lng, c.lat) < a.radiusKm)) return 14;
      return 10;
    }
    const OFM_ATTRIB = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
    let styleSeq = 0;
    async function applyStyle() {
      const seq = ++styleSeq;
      const mz = desiredOffMax();
      if (mz != null) { try { await getTileTemplate(); } catch (e) { /* no saved copy */ } }
      if (seq !== styleSeq || !map) return;
      offMax = mz;
      ready = false;
      const opts = { diff: false };
      if (mz != null && tileTemplate) {
        opts.transformStyle = (prev, next) => {
          next.sources.openmaptiles = { type: 'vector', tiles: [tileTemplate], maxzoom: mz, attribution: OFM_ATTRIB };
          return next;
        };
      }
      map.setStyle(OFM_STYLE[styleKind], opts);
    }

    function build() {
      styleKind = wantedStyle();
      const b = interestLngLat();
      map = new ml.Map({
        container: holder,
        bounds: b, fitBoundsOptions: { padding: padding() },
        attributionControl: { compact: true },
        maxPitch: 70,
        dragRotate: true,
        pitchWithRotate: true,
        fadeDuration: 150,
      });
      map.touchZoomRotate.enableRotation();
      applyStyle();
      map.on('moveend', () => { if (offline && ready && desiredOffMax() !== offMax) applyStyle(); });
      map.on('styleimagemissing', onMissingImage);
      map.on('style.load', () => {
        try { map.setProjection({ type: 'globe' }); } catch (e) { /* older library */ }
        try {
          map.setSky({ 'sky-color': isDark() ? '#0b1a2e' : '#a7cdf2', 'horizon-color': isDark() ? '#1c2a3d' : '#e8f1fb', 'sky-horizon-blend': 0.6, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.4, 9, 0] });
        } catch (e) { /* ignore */ }
        addPinImages();
        decorate();
        ready = true;
        map.once('idle', () => { const attrib = holder.querySelector('.maplibregl-ctrl-attrib'); if (attrib) attrib.classList.remove('maplibregl-compact-show'); });
        refreshData();
        apply3D(false);
      });
      map.on('error', (e) => {
        // A style that can't load at all (offline and never cached): fall back to the outline map.
        if (!ready && e && e.error && /style/i.test(String(e.error.message || e.error))) fail();
      });
      map.on('click', 'finds-pin', (e) => {
        const f = e.features && e.features[0];
        if (f) select(f.properties.idx, false);
      });
      map.on('click', 'finds-cluster', async (e) => {
        const f = e.features && e.features[0];
        if (!f) return;
        try {
          const z = await map.getSource('finds').getClusterExpansionZoom(f.properties.cluster_id);
          map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.3, duration: 500 });
        } catch (err) { /* ignore */ }
      });
      map.on('click', (e) => {
        const hits = map.queryRenderedFeatures(e.point, { layers: ['finds-pin', 'finds-cluster', 'finds-sel'].filter((id) => map.getLayer(id)) });
        if (!hits.length && selected >= 0 && !playing) select(-1);
      });
      ['finds-pin', 'finds-cluster'].forEach((id) => {
        map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
      });
    }

    function interestLngLat() {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const add = (lon, lat) => { x0 = Math.min(x0, lon); x1 = Math.max(x1, lon); y0 = Math.min(y0, lat); y1 = Math.max(y1, lat); };
      located.forEach((f) => add(f.loc.lon, f.loc.lat));
      recap.route.forEach((p) => add(p.lon, p.lat));
      if (game.from) add(game.from.lon, game.from.lat);
      if (game.to) add(game.to.lon, game.to.lat);
      if (x0 === Infinity) return [[-125, 24.5], [-66.5, 49.5]];
      const pad = 0.15;
      if (x1 - x0 < pad) { x0 -= pad; x1 += pad; }
      if (y1 - y0 < pad) { y0 -= pad; y1 += pad; }
      return [[x0, y0], [x1, y1]];
    }

    function loadGame(id) {
      game = gameById(state, id);
      if (!game) return false;
      gameId = id;
      recap = computeRecap(game, Date.now());
      located = recap.finds.filter((f) => f.loc);
      $('mapTitle').textContent = game.name || (id === state.game.id ? 'Trip Map' : 'Saved Game');
      const missing = recap.found - located.length;
      chip.textContent = recap.found === 0 ? 'Plates you find will appear here'
        : located.length === 0 ? 'No locations saved yet'
          : missing ? missing + ' without a location' : '';
      chip.hidden = !chip.textContent;
      $('mapLocate').hidden = !(id === state.game.id && Loc.supported());
      $('glPlay').hidden = located.length + recap.route.length < 2;
      return true;
    }
    function refreshData() {
      if (!map || !ready) return;
      map.getSource('route').setData(routeGeo());
      map.getSource('finds').setData(findsGeo(playing ? playTs : null));
      map.getSource('stops').setData(stopsGeo());
      map.setFilter('found-states', ['in', ['get', 'code'], ['literal', Object.keys(game.found)]]);
      updateSel();
      updateMe();
      updateEnds();
    }
    const endMarkers = {};
    function updateEnds() {
      ['from', 'to'].forEach((k) => {
        const pl = game && game[k];
        if (!pl || !map) { if (endMarkers[k]) { endMarkers[k].remove(); delete endMarkers[k]; } return; }
        if (!endMarkers[k]) {
          const el = document.createElement('div');
          el.className = 'gl-end ' + (k === 'from' ? 'start' : 'dest');
          el.innerHTML = k === 'from' ? ICON.home : ICON.flag;
          el.title = (k === 'from' ? 'Trip start: ' : 'Destination: ') + (pl.name || '');
          endMarkers[k] = new ml.Marker({ element: el }).setLngLat([pl.lon, pl.lat]).addTo(map);
        } else endMarkers[k].setLngLat([pl.lon, pl.lat]);
      });
    }
    function updateSel() {
      if (!map || !ready) return;
      const f = located[selected];
      map.getSource('sel').setData({ type: 'FeatureCollection', features: f ? [{ type: 'Feature', properties: { abbr: f.abbr }, geometry: { type: 'Point', coordinates: [f.loc.lon, f.loc.lat] } }] : [] });
    }
    function updateMe() {
      const me = gameId === state.game.id && Loc.fresh();
      if (!me || !map) { if (meMarker) { meMarker.remove(); meMarker = null; } return; }
      if (!meMarker) {
        const el = document.createElement('div');
        el.className = 'gl-me';
        el.innerHTML = '<span class="gl-me-pulse"></span><span class="gl-me-dot"></span>';
        meMarker = new ml.Marker({ element: el }).setLngLat([me.lon, me.lat]).addTo(map);
      } else meMarker.setLngLat([me.lon, me.lat]);
    }

    function fit(animate) {
      if (!map) return;
      map.fitBounds(interestLngLat(), { padding: padding(), duration: animate && !reduceMotion() ? 900 : 0, pitch: threeD ? 45 : 0, bearing: 0, maxZoom: 14 });
    }

    async function open(opts) {
      opts = opts || {};
      if (failed || !webglOK()) return false;
      try { ml = await loadMapLibre(); } catch (e) { failed = true; return false; }
      if (!loadGame(opts.gameId || state.game.id)) return true;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      layer.classList.add('gl');
      layer.hidden = false;
      docEl.classList.add('map-open');
      requestAnimationFrame(() => layer.classList.add('open'));
      selected = -1; expanded = false; card.hidden = true;
      stopPlay(true);
      panelSpace();
      if (!map) {
        build();
      } else {
        map.resize();
        if (styleKind !== wantedStyle()) setStyleKind(wantedStyle()); else refreshData();
        fit(false);
      }
      const i = opts.abbr ? located.findIndex((f) => f.abbr === opts.abbr) : -1;
      const go = () => {
        if (i >= 0) {
          select(i, false);
          map.jumpTo({ center: [located[i].loc.lon, located[i].loc.lat], zoom: 13 });
        } else if (!opts.abbr && !reduceMotion() && located.length) {
          // A little flourish: sweep in from the whole country.
          const b = interestLngLat();
          map.jumpTo({ center: [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2], zoom: 2.6 });
          setTimeout(() => fit(true), 120);
        }
      };
      if (ready) go(); else map.once('idle', go);
      $('mapDone').focus({ preventScroll: true });
      return true;
    }
    function close() {
      if (layer.hidden) return;
      stopPlay(true);
      layer.classList.remove('open');
      docEl.classList.remove('map-open');
      closeLayers();
      setTimeout(() => { layer.hidden = true; layer.classList.remove('gl'); card.hidden = true; }, reduceMotion() ? 0 : 280);
      Tabs.mapClosed();
    }
    function fail() {
      failed = true;
      close();
      toast({ text: 'The street map couldn’t load, so here’s the built-in map.', duration: 4000 });
      setTimeout(() => MapView.open({ gameId }), 320);
    }

    // ----- pin card (shares the look of the outline map's card) -----
    function cardHTML(f) {
      const p = PLATE_BY_ABBR[f.abbr];
      const n = located.indexOf(f);
      return '<div class="map-card-head">' +
          badge(p.abbr, 'big') +
          '<div class="map-card-title"><strong>' + esc(p.name) + '</strong><span>#' + f.n + ' · ' + esc(formatFoundTime(f.ts, Date.now())) + '</span></div>' +
          '<button type="button" class="map-card-close" data-map="deselect" aria-label="Close">' + ICON.close + '</button>' +
        '</div>' +
        '<div class="map-card-body">' + findFacts(game, recap, f, { extras: true }) + '</div>' +
        '<div class="map-card-foot">' +
          '<button type="button" class="pill" data-map="prev" aria-label="Previous plate"' + (n <= 0 ? ' disabled' : '') + '>' + ICON.chevronLeft + '</button>' +
          '<button type="button" class="pill wide" data-map="details">Details</button>' +
          '<button type="button" class="pill" data-map="next" aria-label="Next plate"' + (n >= located.length - 1 ? ' disabled' : '') + '>' + ICON.chevronRight + '</button>' +
        '</div>';
    }
    function panelSpace() {
      requestAnimationFrame(() => {
        const el = !bar.hidden ? bar : !card.hidden ? card : null;
        layer.style.setProperty('--panel-h', el ? el.offsetHeight + 10 + 'px' : '0px');
      });
    }
    function select(i, fly) {
      selected = i;
      updateSel();
      if (i < 0) { card.hidden = true; panelSpace(); return; }
      const f = located[i];
      card.innerHTML = cardHTML(f);
      card.classList.toggle('expanded', expanded);
      card.hidden = false;
      panelSpace();
      if (fly && map) {
        map.easeTo({ center: [f.loc.lon, f.loc.lat], zoom: Math.max(map.getZoom(), 11), padding: padding(), duration: reduceMotion() ? 0 : 700 });
      }
    }
    card.addEventListener('click', (e) => {
      if (!isOpen()) return;
      const b = e.target.closest('[data-map]');
      if (!b) return;
      e.stopImmediatePropagation();
      const a = b.dataset.map;
      if (a === 'deselect') select(-1);
      if (a === 'prev' && selected > 0) select(selected - 1, true);
      if (a === 'next' && selected < located.length - 1) select(selected + 1, true);
      if (a === 'more') { expanded = !expanded; select(selected, false); }
      if (a === 'details') { const f = located[selected]; if (!Tabs.inMap()) close(); openDetail(gameId, f.abbr); }
    }, true);

    // ----- satellite + 3D buttons -----
    function closeLayers() { /* controls are always visible */ }
    $('glSat').addEventListener('click', () => { satellite = !satellite; applySatellite(); apply3D(false); });
    $('gl3d').addEventListener('click', () => { threeD = !threeD; apply3D(true); });

    // ----- route playback -----
    let playing = false, playTs = null, raf = 0, playPos = 0, playSpeed = 1, lastFrame = 0, path = null, shownFinds = new Set();
    const bar = $('playBar');
    function buildPath() {
      const pts = recap.route.length >= 2 ? recap.route : located.map((f) => ({ t: f.ts, lat: f.loc.lat, lon: f.loc.lon }));
      const out = [];
      let d = 0, prev = null;
      pts.forEach((p) => {
        if (prev) {
          const km = distanceKm(prev.lon, prev.lat, p.lon, p.lat);
          const h = Math.max(1 / 60, (p.t - prev.t) / 36e5);
          if (!((km > 5 && km / h > 250) || km > 400)) d += km;
        }
        out.push({ t: p.t, lat: p.lat, lon: p.lon, d });
        prev = p;
      });
      return { pts: out, total: Math.max(d, 0.001) };
    }
    function at(pos) {
      const pts = path.pts;
      const target = pos * path.total;
      let i = 1;
      while (i < pts.length - 1 && pts[i].d < target) i++;
      const a = pts[i - 1], b = pts[i] || a;
      const span = b.d - a.d;
      const f = span > 0 ? Math.min(1, Math.max(0, (target - a.d) / span)) : 1;
      return { lon: a.lon + (b.lon - a.lon) * f, lat: a.lat + (b.lat - a.lat) * f, t: a.t + (b.t - a.t) * f, i, bearing: bearingOf(a, b) };
    }
    function bearingOf(a, b) {
      const R = Math.PI / 180;
      const y = Math.sin((b.lon - a.lon) * R) * Math.cos(b.lat * R);
      const x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lon - a.lon) * R);
      return (Math.atan2(y, x) / R + 360) % 360;
    }
    function startPlay() {
      if (!map || !ready) return;
      path = buildPath();
      if (path.pts.length < 2) { toast({ text: 'Not enough of a route to play yet.' }); return; }
      select(-1);
      closeLayers();
      playing = true;
      if (playPos >= 1) playPos = 0;
      shownFinds = new Set();
      bar.hidden = false;
      layer.classList.add('playing');
      panelSpace();
      if (!carMarker) {
        const el = document.createElement('div');
        el.className = 'gl-car';
        el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l6.5 16-6.5-3.6-6.5 3.6z" fill="#fff" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>';
        carMarker = new ml.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'viewport' });
      }
      const p0 = at(playPos);
      carMarker.setLngLat([p0.lon, p0.lat]).addTo(map);
      map.easeTo({ center: [p0.lon, p0.lat], zoom: 9.6, pitch: reduceMotion() ? 0 : 50, bearing: reduceMotion() ? 0 : p0.bearing, duration: reduceMotion() ? 0 : 900 });
      setPlayIcon();
      lastFrame = 0;
      setTimeout(() => { if (playing) raf = requestAnimationFrame(frame); }, reduceMotion() ? 0 : 900);
    }
    function pausePlay() {
      playing = false;
      cancelAnimationFrame(raf);
      setPlayIcon();
    }
    function stopPlay(silent) {
      pausePlay();
      playTs = null;
      playPos = 0;
      bar.hidden = true;
      layer.classList.remove('playing');
      panelSpace();
      $('playPop').hidden = true;
      if (carMarker) carMarker.remove();
      if (map && ready) {
        map.getSource('route-play').setData({ type: 'FeatureCollection', features: [] });
        map.getSource('finds').setData(findsGeo());
        if (!silent) { map.easeTo({ pitch: threeD ? 58 : 0, bearing: 0, duration: 500 }); setTimeout(() => fit(true), 520); }
      }
    }
    function setPlayIcon() {
      $('playToggle').innerHTML = playing ? ICON.pause : ICON.play;
      $('playToggle').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    }
    const PLAY_SECONDS = 45; // the whole trip, at 1×
    function frame(now) {
      if (!playing) return;
      const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
      lastFrame = now;
      playPos = Math.min(1, playPos + (dt * playSpeed) / PLAY_SECONDS);
      renderPlay(true);
      if (playPos >= 1) { pausePlay(); playTs = null; map.getSource('finds').setData(findsGeo()); return; }
      raf = requestAnimationFrame(frame);
    }
    let camBearing = null;
    function renderPlay(follow) {
      const p = at(playPos);
      playTs = p.t;
      carMarker.setLngLat([p.lon, p.lat]);
      carMarker.setRotation(p.bearing);
      // Route driven so far.
      const done = path.pts.slice(0, p.i).map((q) => [q.lon, q.lat]).concat([[p.lon, p.lat]]);
      map.getSource('route-play').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: done } });
      // Pins appear as they were found.
      const newly = located.filter((f) => f.ts <= p.t && !shownFinds.has(f.abbr));
      if (newly.length) {
        newly.forEach((f) => shownFinds.add(f.abbr));
        map.getSource('finds').setData(findsGeo(p.t));
        popFind(newly[newly.length - 1]);
      }
      $('playSlider').value = String(Math.round(playPos * 1000));
      const d = new Date(p.t);
      $('playWhen').textContent = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + formatTime(p.t);
      $('playCount').textContent = shownFinds.size + ' of ' + TOTAL;
      if (follow) {
        if (reduceMotion()) { map.jumpTo({ center: [p.lon, p.lat] }); return; }
        if (camBearing == null) camBearing = map.getBearing();
        let diff = ((p.bearing - camBearing + 540) % 360) - 180;
        camBearing = (camBearing + diff * 0.04 + 360) % 360;
        map.jumpTo({ center: [p.lon, p.lat], bearing: camBearing });
      }
    }
    let popTimer = null;
    function popFind(f) {
      const pop = $('playPop');
      pop.innerHTML = badge(f.abbr) + '<span><strong>' + esc(PLATE_BY_ABBR[f.abbr].name) + '</strong><small>#' + f.n + (f.loc ? ' · ' + esc(placeLabel(f.loc, true)) : '') + '</small></span>';
      pop.hidden = false;
      pop.classList.remove('show');
      void pop.offsetWidth;
      pop.classList.add('show');
      clearTimeout(popTimer);
      popTimer = setTimeout(() => { pop.classList.remove('show'); setTimeout(() => { pop.hidden = true; }, 250); }, 2200);
    }
    $('glPlay').addEventListener('click', () => { if (playing || !bar.hidden) stopPlay(false); else startPlay(); });
    $('playToggle').addEventListener('click', () => {
      if (playing) pausePlay();
      else { if (playPos >= 1) { playPos = 0; shownFinds = new Set(); map.getSource('finds').setData(findsGeo(0)); } playing = true; lastFrame = 0; setPlayIcon(); raf = requestAnimationFrame(frame); }
    });
    $('playClose').addEventListener('click', () => stopPlay(false));
    $('playSpeed').addEventListener('click', () => {
      playSpeed = playSpeed === 1 ? 2 : playSpeed === 2 ? 4 : 1;
      $('playSpeed').textContent = playSpeed + '×';
    });
    $('playSlider').addEventListener('input', () => {
      if (!path) return;
      playPos = Number($('playSlider').value) / 1000;
      shownFinds = new Set(located.filter((f) => f.ts <= at(playPos).t).map((f) => f.abbr));
      map.getSource('finds').setData(findsGeo(at(playPos).t));
      renderPlay(true);
    });

    // ----- buttons shared with the outline map -----
    $('mapFit').addEventListener('click', (e) => { if (!isOpen()) return; e.stopImmediatePropagation(); fit(true); }, true);
    $('mapLocate').addEventListener('click', (e) => {
      if (!isOpen()) return;
      e.stopImmediatePropagation();
      const me = Loc.fresh();
      if (me) { updateMe(); map.flyTo({ center: [me.lon, me.lat], zoom: Math.max(map.getZoom(), 14), duration: reduceMotion() ? 0 : 1200 }); return; }
      if (!state.settings.location) { toast({ text: 'Location is off. Turn it on in More › Settings.', duration: 4000 }); return; }
      state.ui.locAsked = true;
      Loc.start();
      toast({ text: 'Finding your location…', duration: 2500 });
      locateWhenReady = true;
    }, true);
    let locateWhenReady = false;
    $('mapDone').addEventListener('click', (e) => { if (!isOpen()) return; e.stopImmediatePropagation(); close(); }, true);
    $('glOffline').addEventListener('click', () => { if (Tabs.inMap()) { Sheet.open(offlinePage); return; } close(); setTimeout(() => Sheet.open(offlinePage), 300); });
    chip.addEventListener('click', (e) => {
      if (!isOpen()) return;
      e.stopImmediatePropagation();
      const missing = recap.found - located.length;
      if (!missing) return;
      showAlert({
        title: missing + ' without a location',
        message: recap.finds.filter((f) => !f.loc).map((f) => PLATE_BY_ABBR[f.abbr].name).join(', ') + '\n\nThese were found before location was turned on, or the phone couldn’t get a GPS fix in time.',
        buttons: [{ label: 'OK', style: 'cancel' }],
      });
    }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen() && alertLayer.hidden && !Sheet.isOpen()) close(); });

    return {
      open, close, isOpen,
      available: () => !failed && webglOK(),
      refresh() { if (isOpen() && loadGame(gameId)) { if (selected >= located.length) selected = -1; refreshData(); if (selected >= 0) select(selected, false); } },
      refreshRoute() { if (isOpen() && gameId === state.game.id && ready) { recap = computeRecap(state.game, Date.now()); map.getSource('route').setData(routeGeo()); } },
      onFix(l) {
        if (!isOpen()) return;
        updateMe();
        if (locateWhenReady) { locateWhenReady = false; map.flyTo({ center: [l.lon, l.lat], zoom: 14, duration: reduceMotion() ? 0 : 1200 }); }
      },
      onTheme() { if (map && isOpen() && styleKind !== wantedStyle()) setStyleKind(wantedStyle()); },
      map: () => map,
      state: () => ({ ready, satellite, threeD, playing, playPos, selected, styleKind }),
    };
  })();

  /* ---------- Offline maps (saved areas) ----------
   * OpenFreeMap allows saving areas for offline use: each download at most 3,000 tiles and
   * 50 MB, at most 4 requests at a time, each started by the user. Bigger areas are split
   * into parts, and the user taps to start each part. */

  const OFFLINE_KEY = 'plateSpotter.offline';
  const TILE_CACHE = 'ofm-saved-v1';
  const PART_TILES = 3000, PART_BYTES = 48 * 1024 * 1024, PARALLEL = 4;

  function loadOffline() {
    try { const d = JSON.parse(localStorage.getItem(OFFLINE_KEY) || '{}'); return { areas: Array.isArray(d.areas) ? d.areas : [] }; } catch (e) { return { areas: [] }; }
  }
  function saveOffline(d) { try { localStorage.setItem(OFFLINE_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ } }

  const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
  const lat2y = (lat, z) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z); };
  const x2lon = (x, z) => (x / 2 ** z) * 360 - 180;
  const y2lat = (y, z) => { const n = Math.PI - (2 * Math.PI * y) / 2 ** z; return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };

  /** Tiles covering a state (zoom 0–10: highways, roads, towns) or a circle around a place (to 14: every street). */
  function areaTiles(area) {
    const out = [];
    const inPoly = area.kind === 'state' ? (lon, lat) => Geo.regionNear(lon, lat) === area.code : null;
    for (let z = 0; z <= area.maxZoom; z++) {
      const [w, s, e, n] = area.bbox;
      const x0 = lon2x(w, z), x1 = lon2x(e, z), y0 = lat2y(n, z), y1 = lat2y(s, z);
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          if (inPoly && z >= 6) {
            // Keep only tiles that touch the state: test a 3×3 grid of points in the tile, then its neighbours' edges.
            const lw = x2lon(x, z), le = x2lon(x + 1, z), ln = y2lat(y, z), ls = y2lat(y + 1, z);
            let hit = false;
            for (let i = 0; i <= 2 && !hit; i++) for (let j = 0; j <= 2 && !hit; j++) hit = inPoly(lw + ((le - lw) * i) / 2, ln + ((ls - ln) * j) / 2);
            if (!hit) continue;
          }
          if (area.kind === 'around' && z >= 8) {
            const cx = x2lon(x + 0.5, z), cy = y2lat(y + 0.5, z);
            const half = distanceKm(x2lon(x, z), y2lat(y, z), cx, cy);
            if (distanceKm(area.center[0], area.center[1], cx, cy) > area.radiusKm + half) continue;
          }
          out.push(z + '/' + x + '/' + y);
        }
      }
    }
    return out;
  }
  function stateBox(code) {
    let w = 180, s = 90, e = -180, n = -90;
    const r = Geo.regions().find((x) => x.code === code);
    r.rings.forEach((ring) => ring.forEach(([lon, lat]) => { w = Math.min(w, lon); e = Math.max(e, lon); s = Math.min(s, lat); n = Math.max(n, lat); }));
    return [w - 0.05, s - 0.05, e + 0.05, n + 0.05];
  }

  let tileTemplate = null;
  async function getTileTemplate() {
    if (tileTemplate) return tileTemplate;
    const r = await fetch('https://tiles.openfreemap.org/planet');
    const j = await r.json();
    tileTemplate = j.tiles[0];
    return tileTemplate;
  }
  /** Style, icons and fonts, so a saved area also has labels when offline. */
  async function saveMapAssets() {
    const cache = await caches.open('ofm-assets-v1');
    const urls = [OFM_STYLE.light, OFM_STYLE.dark, 'https://tiles.openfreemap.org/planet'];
    let sprite = null;
    const fonts = new Set();
    for (const u of [OFM_STYLE.light, OFM_STYLE.dark]) {
      try {
        const st = await (await fetch(u)).json();
        sprite = st.sprite;
        st.layers.forEach((l) => { const f = l.layout && l.layout['text-font']; if (Array.isArray(f)) fonts.add(f.join(',')); });
      } catch (e) { /* keep going */ }
    }
    fonts.add('Noto Sans Regular');
    if (sprite) ['', '@2x'].forEach((r) => { urls.push(sprite + r + '.json', sprite + r + '.png'); });
    fonts.forEach((f) => ['0-255', '256-511', '8192-8447'].forEach((range) => urls.push('https://tiles.openfreemap.org/fonts/' + f + '/' + range + '.pbf')));
    await Promise.all(urls.map(async (u) => {
      try { const r = await fetch(u); if (r.ok) await cache.put(u, r); } catch (e) { /* ignore */ }
    }));
  }

  const Offline = (function () {
    let job = null; // { area, tiles, next, part, bytes, done, running, cancel }

    async function runPart(area) {
      const data = loadOffline();
      const a = data.areas.find((x) => x.id === area.id);
      if (!a || job) return;
      const tiles = areaTiles(a);
      const tpl = await getTileTemplate();
      const cache = await caches.open(TILE_CACHE);
      if (!a.assets) { await saveMapAssets(); a.assets = true; }
      job = { id: a.id, total: tiles.length, next: a.next || 0, startedAt: a.next || 0, partBytes: 0, cancel: false };
      Sheet.refresh();
      const nextTile = () => {
        if (job.cancel) return null;
        if (job.next >= tiles.length) return null;
        if (job.next - job.startedAt >= PART_TILES || job.partBytes >= PART_BYTES) return null;
        return tiles[job.next++];
      };
      const worker = async () => {
        let t;
        while ((t = nextTile())) {
          const [z, x, y] = t.split('/');
          const key = 'https://ofm.saved/tile/' + t;
          try {
            if (await cache.match(key)) continue;
            const r = await fetch(tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y) + '?ps-save=1');
            if (!r.ok) continue;
            const buf = await r.arrayBuffer();
            job.partBytes += buf.byteLength;
            a.bytes = (a.bytes || 0) + buf.byteLength;
            await cache.put(key, new Response(buf, { headers: { 'Content-Type': 'application/x-protobuf' } }));
          } catch (e) { if (!navigator.onLine) { job.cancel = true; } }
          if (job.next % 40 === 0) progress(a);
        }
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
      a.next = job.next;
      a.tiles = tiles.length;
      a.done = a.next >= tiles.length;
      a.savedAt = Date.now();
      const stopped = job.cancel;
      job = null;
      const d2 = loadOffline();
      d2.areas = d2.areas.map((x) => (x.id === a.id ? a : x));
      saveOffline(d2);
      Sheet.refresh();
      if (stopped && !navigator.onLine) toast({ text: 'Download paused: no connection. Tap Continue when you’re back online.', duration: 5000 });
      else if (a.done) toast({ text: a.name + ' saved for offline use', icon: 'check', duration: 4000 });
      else toast({ text: 'Part saved. Tap Continue to download the next part.', duration: 4500 });
    }
    function progress(a) {
      const el = document.querySelector('[data-progress="' + a.id + '"]');
      if (el && job) {
        el.style.setProperty('--p', (job.next / job.total).toFixed(3));
        const t = document.querySelector('[data-progress-text="' + a.id + '"]');
        if (t) t.textContent = Math.round((job.next / job.total) * 100) + '% · ' + formatBytes(a.bytes || 0);
      }
    }
    function addArea(area) {
      const d = loadOffline();
      if (d.areas.some((x) => x.id === area.id)) return d.areas.find((x) => x.id === area.id);
      d.areas.push(area);
      saveOffline(d);
      return area;
    }
    async function removeArea(id) {
      const d = loadOffline();
      const gone = d.areas.find((x) => x.id === id);
      d.areas = d.areas.filter((x) => x.id !== id);
      saveOffline(d);
      if (!gone) return;
      // Delete tiles no other saved area still uses.
      const keep = new Set();
      d.areas.forEach((a) => areaTiles(a).forEach((t) => keep.add(t)));
      const cache = await caches.open(TILE_CACHE);
      await Promise.all(areaTiles(gone).filter((t) => !keep.has(t)).map((t) => cache.delete('https://ofm.saved/tile/' + t)));
    }
    return { runPart, addArea, removeArea, busy: () => !!job, current: () => job, cancel: () => { if (job) job.cancel = true; } };
  })();

  function formatBytes(b) {
    if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB';
    if (b < 1024 * 1024 * 1024) return (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
    return (b / 1024 / 1024 / 1024).toFixed(1) + ' GB';
  }

  let storageInfo = null;
  const offlinePage = {
    title: 'Offline Maps',
    render() {
      const d = loadOffline();
      const job = Offline.current();
      const rows = d.areas.map((a) => {
        const total = a.tiles || areaTiles(a).length;
        const next = job && job.id === a.id ? job.next : a.next || 0;
        const pct = Math.min(1, next / total);
        const partsLeft = Math.ceil((total - next) / PART_TILES);
        const status = job && job.id === a.id ? Math.round(pct * 100) + '% · ' + formatBytes(a.bytes || 0)
          : a.done ? 'Saved · ' + formatBytes(a.bytes || 0)
            : next ? Math.round(pct * 100) + '% saved · ' + partsLeft + (partsLeft === 1 ? ' part' : ' parts') + ' left'
              : 'About ' + Math.max(1, Math.ceil(total / PART_TILES)) + (Math.ceil(total / PART_TILES) > 1 ? ' parts' : ' part') + ' · ~' + formatBytes(total * 22000);
        return '<div class="cell offline-cell">' +
          '<span class="cell-icon" style="background:var(' + (a.done ? '--green' : '--blue') + ')">' + (a.done ? ICON.check : ICON.export) + '</span>' +
          '<span class="find-main"><span>' + esc(a.name) + '</span><small data-progress-text="' + a.id + '">' + esc(status) + '</small>' +
            (!a.done ? '<span class="progress-line" data-progress="' + a.id + '" style="--p:' + pct.toFixed(3) + '"></span>' : '') + '</span>' +
          (job && job.id === a.id ? '<button type="button" class="pill" data-action="pause" data-id="' + a.id + '">Pause</button>'
            : !a.done ? '<button type="button" class="pill primary" data-action="download" data-id="' + a.id + '"' + (job ? ' disabled' : '') + '>' + (next ? 'Continue' : 'Download') + '</button>' : '') +
          '<button type="button" class="pill icon-only" data-action="remove" data-id="' + a.id + '" aria-label="Delete ' + esc(a.name) + '">' + ICON.trash + '</button>' +
          '</div>';
      }).join('');
      const used = storageInfo ? formatBytes(storageInfo.usage || 0) + ' used' + (storageInfo.quota ? ' of ' + formatBytes(storageInfo.quota) + ' available' : '') : '';
      return '<div class="page-pad">' +
        '<p class="group-footer intro">Save the states you’ll drive through while you’re on Wi-Fi. The street map then works there with no signal. Satellite photos need a connection.</p>' +
        (rows ? group(rows, 'Saved Areas') : '') +
        group(
          cell({ action: 'addState', icon: 'map', color: 'var(--teal)', label: 'Save a State or Province', chevron: true }) +
          cell({ action: 'addHere', icon: 'pin', color: 'var(--blue)', label: 'Save Every Street Around Me' }),
          'Add', 'A state includes highways, main roads and every town. “Around me” saves every street within about 10 miles of where you are. Big states download in parts of up to 3,000 map tiles; tap Continue to start each part.') +
        (used ? '<p class="group-footer">' + esc(used) + ' on this phone.</p>' : '') +
        '<p class="group-footer">Map data © OpenStreetMap contributors, tiles from OpenFreeMap (© OpenMapTiles).</p>' +
        '</div>';
    },
    mounted() {
      if (navigator.storage && navigator.storage.estimate && !storageInfo) {
        navigator.storage.estimate().then((e) => { storageInfo = e; Sheet.refresh(); }).catch(() => {});
      }
    },
    actions: {
      addState: () => Sheet.push(statePickerPage),
      addHere: async () => {
        if (!navigator.onLine) { toast({ text: 'Connect to the internet to download maps.' }); return; }
        if (!state.settings.location || !Loc.supported()) { toast({ text: 'Turn on location in More › Settings first.', duration: 3500 }); return; }
        const last = Loc.last();
        let me = Loc.fresh() || (last && Date.now() - last.t < 10 * 60000 ? last : null);
        if (!me) {
          state.ui.locAsked = true;
          toast({ text: 'Finding your location…', duration: 2500 });
          me = await new Promise((res) => {
            navigator.geolocation.getCurrentPosition((pos) => res({ lat: pos.coords.latitude, lon: pos.coords.longitude, t: Date.now() }),
              () => res(null), { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
          });
          if (!me) { toast({ text: 'Couldn’t find your location. Check Location Services for this app.', duration: 4500 }); return; }
          Loc.start();
        }
        const near = placeOf(me);
        const name = 'Around ' + (near && near.city ? near.city.name + ', ' + near.city.region : fmtCoord(me));
        const r = 16;
        const dLat = r / 111, dLon = r / (111 * Math.cos((me.lat * Math.PI) / 180));
        const a = Offline.addArea({ id: 'here-' + Date.now().toString(36), kind: 'around', name, center: [me.lon, me.lat], radiusKm: r,
          bbox: [me.lon - dLon, me.lat - dLat, me.lon + dLon, me.lat + dLat], maxZoom: 14, next: 0, bytes: 0, done: false });
        Sheet.refresh();
        Offline.runPart(a);
      },
      download: (el) => {
        if (!navigator.onLine) { toast({ text: 'Connect to the internet to download maps.' }); return; }
        const a = loadOffline().areas.find((x) => x.id === el.dataset.id);
        if (a) Offline.runPart(a);
      },
      pause: () => Offline.cancel(),
      remove: async (el) => {
        const a = loadOffline().areas.find((x) => x.id === el.dataset.id);
        if (!a) return;
        const r = await showAlert({ title: 'Delete ' + a.name + '?', message: 'The map for this area will need a connection again.',
          buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Delete', style: 'destructive', value: true }] });
        if (!r.value) return;
        if (Offline.current() && Offline.current().id === a.id) Offline.cancel();
        await Offline.removeArea(a.id);
        storageInfo = null;
        Sheet.refresh();
      },
    },
  };

  const statePickerPage = {
    title: 'Choose a State',
    render() {
      const saved = new Set(loadOffline().areas.filter((a) => a.kind === 'state').map((a) => a.code));
      return '<div class="page-pad">' +
        group(SORTED_PLATES.filter((p) => p.abbr !== 'MX').map((p) =>
          '<button type="button" class="cell" data-action="pick" data-code="' + p.abbr + '"' + (saved.has(p.abbr) ? ' disabled' : '') + '>' +
            badge(p.abbr, 'small') + '<span class="cell-label">' + esc(p.name) + '</span>' +
            (saved.has(p.abbr) ? '<span class="cell-value">Added</span>' : '<span class="cell-chevron">' + ICON.plus + '</span>') +
          '</button>').join('')) +
        '</div>';
    },
    actions: {
      pick: (el) => {
        const code = el.dataset.code;
        const a = Offline.addArea({ id: 'st-' + code, kind: 'state', code, name: PLATE_BY_ABBR[code].name, bbox: stateBox(code), maxZoom: 10, next: 0, bytes: 0, done: false });
        a.tiles = areaTiles(a).length;
        const d = loadOffline(); d.areas = d.areas.map((x) => (x.id === a.id ? a : x)); saveOffline(d);
        Sheet.pop();
        if (navigator.onLine) Offline.runPart(a);
      },
    },
  };

  /** The map: the street map where possible, the built-in outline map otherwise. */
  /* ---------- Moving a plate's pin ----------
   * A street map with a pin fixed in the middle: drag the map until the pin sits where you
   * saw the plate, then save. Works for any found plate, in this trip or a saved one. */
  /* ---------- Address search ----------
   * Uses OpenStreetMap's Nominatim. Its rules (operations.osmfoundation.org/policies/nominatim):
   * searches only when the person asks (no search-as-you-type), at most one per second, results
   * kept and reused, the source credited, and the service can be switched without an app update:
   * search-config.json on the website names the service (or turns address search off). */
  const AddressSearch = (function () {
    const DEFAULT = { url: 'https://nominatim.openstreetmap.org/search', credit: 'OpenStreetMap Nominatim', creditUrl: 'https://nominatim.openstreetmap.org/' };
    const CACHE_KEY = 'plateSpotter.addrCache';
    let config = null, configAt = 0, last = 0;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { cache = {}; }
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    async function getConfig() {
      if (config && Date.now() - configAt < 6 * 36e5) return config;
      try {
        const r = await fetch('search-config.json?t=' + Date.now(), { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (j && typeof j.addressSearch === 'string') {
          config = { url: j.addressSearch, credit: String(j.credit || DEFAULT.credit), creditUrl: String(j.creditUrl || DEFAULT.creditUrl) };
        }
      } catch (e) { /* offline or missing: keep what we had */ }
      if (!config) config = DEFAULT;
      configAt = Date.now();
      return config;
    }
    function remember(key, results) {
      cache[key] = { t: Date.now(), r: results };
      const keys = Object.keys(cache);
      if (keys.length > 60) keys.sort((a, b) => cache[a].t - cache[b].t).slice(0, keys.length - 60).forEach((k) => delete cache[k]);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* ignore */ }
    }
    /** How close to zoom for a result: a house or business, a street, or a whole town. */
    const zoomFor = (x) => { const rank = +x.place_rank || 0; return rank >= 26 ? 17 : rank >= 17 ? 15 : rank >= 13 ? 12 : 9; };

    async function find(text, near) {
      const key = norm(text);
      if (!key) return { results: [] };
      const cfg = await getConfig();
      const out = (results) => ({ results, credit: cfg.credit, creditUrl: cfg.creditUrl });
      const hit = cache[key];
      if (hit && Date.now() - hit.t < 30 * 864e5) return out(hit.r);
      if (!cfg.url) return { error: 'Address search is turned off for now. Type a town name, or drag the map.' };
      if (!navigator.onLine) return { error: 'Address search needs signal. Town names still work, or drag the map.' };
      const since = Date.now() - last;
      if (since < 1100) await wait(1100 - since);
      last = Date.now();
      const params = new URLSearchParams({ q: text.trim().slice(0, 200), format: 'jsonv2', limit: '5', countrycodes: 'us,ca,mx', 'accept-language': 'en' });
      if (near) params.set('viewbox', [near.lon - 4, near.lat + 3, near.lon + 4, near.lat - 3].map((v) => v.toFixed(3)).join(','));
      let res;
      try {
        res = await fetch(cfg.url + '?' + params.toString(), { credentials: 'omit' });
      } catch (e) { return { error: 'Couldn’t reach address search. Check your signal and try again.' }; }
      if (res.status === 429 || res.status === 403) return { error: 'Address search is busy. Try again in a minute, or drag the map.' };
      if (!res.ok) return { error: 'Address search isn’t working right now. Try a town name, or drag the map.' };
      let list = [];
      try { list = await res.json(); } catch (e) { list = []; }
      const results = (Array.isArray(list) ? list : []).map((x) => {
        const lat = parseFloat(x.lat), lon = parseFloat(x.lon);
        if (!isNum(lat) || !isNum(lon)) return null;
        const parts = String(x.display_name || '').split(',').map((v) => v.trim()).filter(Boolean);
        const title = x.name || parts[0] || 'Result';
        const detail = parts.filter((v) => v !== title && v !== 'United States' && v !== 'Canada' && v !== 'México' && v !== 'Mexico').slice(0, 4).join(', ');
        return { lat, lon, title: title.slice(0, 80), detail: detail.slice(0, 120), zoom: zoomFor(x) };
      }).filter(Boolean);
      remember(key, results);
      return out(results);
    }
    return { find };
  })();

  const PinPicker = (function () {
    let el = null, map = null, mapFailed = false, styleKind = null;
    let cur = null; // { gameId, abbr } for a plate, or { gameId, which: 'from' | 'to' } for the trip's ends
    const q = (sel) => el.querySelector(sel);
    const HOME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5L12 5l8 6.5V20h-5v-5H9v5H4z" fill="currentColor"/></svg>';
    const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4M6 4h11l-2 4 2 4H6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    function buildDom() {
      el = document.createElement('div');
      el.className = 'picker';
      el.hidden = true;
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML =
        '<div class="picker-map" id="pickerMap"></div>' +
        '<div class="picker-pin" aria-hidden="true"><span class="picker-pin-head"></span><span class="picker-pin-dot"></span></div>' +
        '<div class="picker-top"><button type="button" class="picker-cancel">Cancel</button><h2 class="picker-title"></h2><span></span>' +
          '<div class="picker-search"><input type="search" class="field" placeholder="Search an address or town" autocomplete="off" autocorrect="off" autocapitalize="words" enterkeyhint="search"><ul class="picker-results" hidden></ul></div>' +
        '</div>' +
        '<p class="picker-hint">Drag the map to move the pin</p>' +
        '<p class="picker-note" hidden></p>' +
        '<div class="picker-card">' +
          '<p class="picker-place"></p>' +
          '<p class="picker-when"></p>' +
          '<div class="picker-row">' +
            '<button type="button" class="picker-sec picker-me">' + ICON.pin + '<span>My Location</span></button>' +
            '<button type="button" class="picker-sec picker-gps" hidden>' + ICON.restore + '<span>GPS Spot</span></button>' +
            '<button type="button" class="picker-sec picker-clear" hidden>' + ICON.trash + '<span>Remove</span></button>' +
          '</div>' +
          '<button type="button" class="picker-save">Save Location</button>' +
        '</div>';
      document.body.appendChild(el);
      q('.picker-cancel').addEventListener('click', close);
      q('.picker-save').addEventListener('click', save);
      q('.picker-me').addEventListener('click', toMe);
      q('.picker-gps').addEventListener('click', toGps);
      q('.picker-clear').addEventListener('click', clearEnd);
      const input = q('.picker-search input'), list = q('.picker-results');
      input.addEventListener('input', () => showResults(input.value));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); addressSearch(input.value); }
      });
      list.addEventListener('mousedown', (e) => e.preventDefault());
      list.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        if (e.target.closest('button[data-addr]')) { addressSearch(input.value); return; }
        const btn = e.target.closest('button[data-i], button[data-a]');
        if (!btn || !map) return;
        const c = btn.dataset.i != null ? lastResults[+btn.dataset.i] : lastAddr[+btn.dataset.a];
        input.value = ''; list.hidden = true; input.blur();
        map.flyTo({ center: [c.lon, c.lat], zoom: c.zoom || Math.max(map.getZoom(), 12), duration: reduceMotion() ? 0 : 900 });
      });
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    }

    let lastResults = [], lastAddr = [];
    const addrRow = (text) => '<li><button type="button" class="addr-go" data-addr="1">' + ICON.pin + '<span>Search for “<b>' + esc(text.trim().slice(0, 60)) + '</b>”</span></button></li>';
    /** While typing: towns from the map data built into the app (works with no signal), plus a row to
     *  look up the full address. Addresses are only looked up when you ask (the lookup service's rules). */
    function showResults(text) {
      const list = q('.picker-results');
      const t = norm(text);
      if (t.length < 2) { list.hidden = true; return; }
      if (!Geo.ready()) { list.innerHTML = addrRow(text); list.hidden = false; return; }
      const scored = [];
      for (const c of Geo.cities()) {
        const n = norm(c.name);
        const full = norm(c.name + ' ' + c.region);
        let sc = n === t ? 0 : n.startsWith(t) ? 1 : full.startsWith(t) ? 1.5 : n.includes(t) ? 2 : -1;
        if (sc < 0) continue;
        scored.push([sc + c.rank * 0.1, c]);
      }
      scored.sort((x, y) => x[0] - y[0]);
      lastResults = scored.slice(0, 6).map((x) => x[1]);
      list.innerHTML = (t.length >= 3 ? addrRow(text) : '') +
        lastResults.map((c, i) => '<li><button type="button" data-i="' + i + '"><b>' + esc(c.name.replace(/\s+/g, ' ')) + '</b>, ' + esc(c.region) + '</button></li>').join('');
      list.hidden = !list.innerHTML;
    }

    async function addressSearch(text) {
      const list = q('.picker-results');
      const t = String(text || '').trim();
      if (t.length < 3) return;
      list.innerHTML = '<li class="none">Searching…</li>';
      list.hidden = false;
      const c = center();
      const r = await AddressSearch.find(t, c ? { lat: c.lat, lon: c.lng } : null);
      if (norm(q('.picker-search input').value) !== norm(t)) return; // typed something else meanwhile
      if (r.error) {
        // Keep the built-in town matches below the message, so you can still jump with no signal.
        showResults(t);
        list.innerHTML = '<li class="none">' + esc(r.error) + '</li>' + list.innerHTML.replace(/^<li><button type="button" class="addr-go"[\s\S]*?<\/li>/, '');
        list.hidden = false;
        return;
      }
      lastAddr = r.results;
      list.innerHTML = (r.results.length
        ? r.results.map((x, i) => '<li><button type="button" class="addr" data-a="' + i + '"><b>' + esc(x.title) + '</b><small>' + esc(x.detail) + '</small></button></li>').join('')
        : '<li class="none">No match. Try adding the city and state.</li>') +
        '<li class="credit">Address search: <a href="' + esc(r.creditUrl) + '" target="_blank" rel="noopener">' + esc(r.credit) + '</a>, data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</li>';
    }

    const center = () => (map ? map.getCenter() : null);
    const isEnd = () => !!(cur && cur.which);
    function showPlace() {
      const c = center();
      q('.picker-place').textContent = c ? placeLabel({ lat: c.lat, lon: c.lng }) || 'Here' : '';
      const w = q('.picker-when');
      const game = cur && gameById(state, cur.gameId);
      if (isEnd()) { w.textContent = cur.which === 'from' ? 'Where your trip starts' : 'Where your trip ends'; w.classList.add('off'); return; }
      if (!c || !game || !game.found[cur.abbr]) { w.textContent = ''; return; }
      const ts = game.found[cur.abbr];
      const hit = timeAtSpot(game, cur.abbr, c.lat, c.lng, ts);
      const t = hit ? hit.t : ts;
      const n = 1 + Object.entries(game.found).filter(([a, x]) => a !== cur.abbr && (x < t || (x === t && a < cur.abbr))).length;
      const nth = n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
      w.textContent = hit ? (hit.est ? 'About ' : 'Passed here ') + fmtWhenShort(t) + ' · ' + nth + ' plate'
        : 'Not on your route, so the time stays ' + fmtWhenShort(t);
      w.classList.toggle('off', !hit);
    }
    function note(text) { const n = q('.picker-note'); n.textContent = text || ''; n.hidden = !text; }

    /** Where to start: the pin, or for a plate without one, where the trip was at that time. */
    function startView(game, target) {
      const route = routePoints(Object.assign({}, game, { from: null, to: null })).filter((p) => !p.anchor);
      const me = Loc.last();
      if (target.which) {
        const pl = game[target.which];
        if (pl) return { lng: pl.lon, lat: pl.lat, zoom: 12 };
        const p = target.which === 'from' ? route[0] : route[route.length - 1];
        if (p) return { lng: p.lon, lat: p.lat, zoom: 9 };
        if (me) return { lng: me.lon, lat: me.lat, zoom: 10 };
        return { lng: -96, lat: 38.5, zoom: 3 };
      }
      const l = game.locs[target.abbr];
      if (l) return { lng: l.lon, lat: l.lat, zoom: 15 };
      const ts = game.found[target.abbr];
      let best = null;
      route.forEach((p) => { if (!best || Math.abs(p.t - ts) < Math.abs(best.t - ts)) best = p; });
      if (best) return { lng: best.lon, lat: best.lat, zoom: 12 };
      if (me) return { lng: me.lon, lat: me.lat, zoom: 12 };
      return { lng: -96, lat: 38.5, zoom: 3 };
    }

    async function ensureMap(view) {
      if (map) {
        const want = isDark() ? 'dark' : 'light';
        if (want !== styleKind) { styleKind = want; map.setStyle(OFM_STYLE[want]); }
        map.resize();
        map.jumpTo({ center: [view.lng, view.lat], zoom: view.zoom, bearing: 0, pitch: 0 });
        return true;
      }
      if (mapFailed || !webglOK()) return false;
      let ml;
      try { ml = await loadMapLibre(); } catch (e) { mapFailed = true; return false; }
      styleKind = isDark() ? 'dark' : 'light';
      try {
        map = new ml.Map({
          container: q('.picker-map'),
          style: OFM_STYLE[styleKind],
          center: [view.lng, view.lat], zoom: view.zoom,
          attributionControl: { compact: true },
          dragRotate: false, pitchWithRotate: false, maxPitch: 0,
          fadeDuration: 150,
        });
      } catch (e) { mapFailed = true; return false; }
      map.touchZoomRotate.disableRotation();
      map.once('idle', () => { const a = el.querySelector('.maplibregl-ctrl-attrib'); if (a) a.classList.remove('maplibregl-compact-show'); });
      map.on('movestart', () => el.classList.add('moving'));
      map.on('moveend', () => { el.classList.remove('moving'); showPlace(); });
      map.on('error', () => { if (!navigator.onLine) note('No street map here without signal. You can still place the pin, or use My Location.'); });
      return true;
    }

    async function show(target) {
      const game = gameById(state, target.gameId);
      if (!game) return;
      if (!target.which && !game.found[target.abbr]) return;
      if (!el) buildDom();
      cur = target;
      const head = q('.picker-pin-head');
      if (target.which) {
        const pl = game[target.which];
        q('.picker-title').textContent = target.which === 'from' ? 'Trip Start' : 'Destination';
        head.innerHTML = '<b>' + (target.which === 'from' ? HOME : FLAG) + '</b>';
        el.style.setProperty('--pin', target.which === 'from' ? 'var(--indigo)' : 'var(--red)');
        q('.picker-gps').hidden = true;
        q('.picker-clear').hidden = !pl;
        q('.picker-save').textContent = 'Save ' + (target.which === 'from' ? 'Start' : 'Destination');
        el.classList.add('ends');
      } else {
        const p = PLATE_BY_ABBR[target.abbr];
        q('.picker-title').textContent = (game.locs[target.abbr] ? 'Move ' : 'Place ') + p.name;
        head.innerHTML = '<b>' + target.abbr + '</b>';
        el.style.setProperty('--pin', 'var(--r-' + regionOf(target.abbr) + ')');
        const i = game.info[target.abbr] || {};
        q('.picker-gps').hidden = !(isNum(i.gpsLat) && isNum(i.gpsLon) && game.locs[target.abbr] && game.locs[target.abbr].moved);
        q('.picker-clear').hidden = true;
        q('.picker-save').textContent = 'Save Location';
        el.classList.remove('ends');
      }
      q('.picker-search input').value = '';
      q('.picker-results').hidden = true;
      note('');
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add('open'));
      const okMap = await ensureMap(startView(game, target));
      if (!okMap) {
        close();
        const r = await showAlert({
          title: 'Map Not Available',
          message: 'The street map can’t load on this phone right now. You can use where you are now instead.',
          buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Use My Location', style: 'preferred', value: true }],
        });
        if (r.value) hereNow(target);
        return;
      }
      map.once('idle', showPlace);
      showPlace();
    }
    const open = (gameId, abbr) => show({ gameId, abbr });
    const openEnd = (gameId, which) => show({ gameId, which });

    function close() {
      if (!el || el.hidden) return;
      el.classList.remove('open');
      setTimeout(() => { el.hidden = true; }, 250);
      cur = null;
    }

    function getMe() {
      const f = Loc.fresh();
      if (f) return Promise.resolve(f);
      return new Promise((res) => {
        if (!navigator.geolocation) { res({ err: 2 }); return; }
        navigator.geolocation.getCurrentPosition((pos) => res({ lat: pos.coords.latitude, lon: pos.coords.longitude }), (e) => res({ err: e && e.code }), { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 });
      });
    }
    async function toMe() {
      note('Finding you…');
      const me = await getMe();
      if (me.err != null) { note(me.err === 1 ? 'Location is blocked for this app. Allow it in iPhone Settings › Privacy › Location Services.' : 'Couldn’t get a GPS fix. Try again in a moment.'); return; }
      note('');
      if (map) map.flyTo({ center: [me.lon, me.lat], zoom: Math.max(map.getZoom(), 15), duration: reduceMotion() ? 0 : 700 });
    }
    function toGps() {
      const g = cur && gameById(state, cur.gameId);
      const i = g && cur.abbr && g.info[cur.abbr];
      if (i && isNum(i.gpsLat) && map) map.flyTo({ center: [i.gpsLon, i.gpsLat], zoom: Math.max(map.getZoom(), 15), duration: reduceMotion() ? 0 : 700 });
    }

    function finish(target, place, text) {
      const game = gameById(state, target.gameId);
      if (!game) return;
      const before = snapshot();
      if (!place(game)) return;
      commit();
      try { MapView.refresh(); } catch (e) { /* ignore */ }
      try { Tabs.refresh(); } catch (e) { /* ignore */ }
      if (game === state.game) GapFill.soon(1500);
      const undo = () => { restoreSnap(before); commit(); try { MapView.refresh(); Tabs.refresh(); } catch (e) { /* ignore */ } };
      toast({ text: text(game), duration: 5000, action: { label: 'Undo', undo: true, fn: undo } });
    }
    const placeName = (lat, lon) => {
      const pl = placeOf({ lat, lon });
      return pl && pl.city && pl.city.km < 25 ? pl.city.name.replace(/\s+/g, ' ') + ', ' + pl.city.region : placeLabel({ lat, lon }) || '';
    };
    function setEnd(g, which, lat, lon) {
      const pl = sanitizePlace({ lat, lon, name: placeName(lat, lon) });
      if (!pl) return false;
      g[which] = pl;
      renumberFinds(g);
      return true;
    }
    const endText = (which) => (g) => (which === 'from' ? 'Trip start: ' : 'Destination: ') + ((g[which] && g[which].name) || 'saved');
    function save() {
      if (!cur || !map) return;
      const target = cur, c = center();
      close();
      if (target.which) { finish(target, (g) => setEnd(g, target.which, c.lat, c.lng), endText(target.which)); return; }
      const { abbr } = target;
      const game = gameById(state, target.gameId), i = game && game.info[abbr];
      const backToGps = i && isNum(i.gpsLat) && distanceKm(c.lng, c.lat, i.gpsLon, i.gpsLat) < 0.005;
      finish(target, (g) => (backToGps ? resetPin(g, abbr) : movePin(g, abbr, c.lat, c.lng, Date.now())), (g) => {
        const iNow = g.info[abbr] || {};
        return PLATE_BY_ABBR[abbr].name + '’s pin moved' + ((iNow.timeFrom || '').startsWith('route') ? ' · now ' + fmtWhenShort(g.found[abbr]) : '');
      });
    }
    function clearEnd() {
      if (!cur || !cur.which) return;
      const target = cur;
      close();
      finish(target, (g) => { if (!g[target.which]) return false; g[target.which] = null; renumberFinds(g); return true; },
        () => (target.which === 'from' ? 'Trip start removed' : 'Destination removed'));
    }
    async function hereNow(target) {
      const me = await getMe();
      if (me.err != null) { toast({ text: 'Couldn’t get your location.', duration: 3000 }); return; }
      if (target.which) finish(target, (g) => setEnd(g, target.which, me.lat, me.lon), endText(target.which));
      else finish(target, (g) => movePin(g, target.abbr, me.lat, me.lon, Date.now()), () => PLATE_BY_ABBR[target.abbr].name + '’s pin moved');
    }

    return { open, openEnd, close, isOpen: () => !!(el && !el.hidden) };
  })();

  const MapView = {
    async open(opts) {
      if (Sheet.isOpen() && docEl.classList.contains('tab-map')) Sheet.close();
      if (GLMap.available() && await GLMap.open(opts)) return;
      SvgMap.open(opts);
    },
    close() { GLMap.close(); SvgMap.close(); },
    isOpen: () => GLMap.isOpen() || SvgMap.isOpen(),
    refresh() { GLMap.refresh(); SvgMap.refresh(); },
    refreshRoute() { GLMap.refreshRoute(); SvgMap.refreshRoute(); },
    onFix(l) { GLMap.onFix(l); SvgMap.onFix(l); },
    view: () => SvgMap.view(),
  };

  /* ---------- Find details (map card + detail page) ---------- */

  function factRow(label, value, sub) {
    return '<div class="fact"><span class="fact-label">' + esc(label) + '</span><span class="fact-value">' + esc(value) +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></div>';
  }

  const FIRST_LABEL = { west: 'Western', midwest: 'Midwest', south: 'Southern', northeast: 'Northeast', canada: 'Canadian', mexico: 'Mexican' };

  /** How unusual a find is, from how far the plate is from home. */
  function rarityOf(f) {
    if (f.homeKm == null) return null;
    if (f.inHome) return { tier: 1, label: 'Local plate' };
    if (f.abbr === 'AK' || f.abbr === 'HI' || f.homeKm >= 2000) return { tier: 4, label: 'Rare find!' };
    if (f.homeKm >= 900) return { tier: 3, label: 'Long way from home' };
    return { tier: 2, label: 'From nearby' };
  }

  /** The fun little badges for one find: rarity, firsts, quick doubles. */
  function findBadges(recap, f) {
    const out = [];
    const r = rarityOf(f);
    if (r) out.push({ cls: 'r' + r.tier, text: '★'.repeat(r.tier) + ' ' + r.label });
    if (f.n === 1) out.push({ cls: 'first', text: 'First plate of the trip!' });
    else {
      const reg = regionOf(f.abbr);
      const earlier = recap.finds.some((x) => x.n < f.n && regionOf(x.abbr) === reg);
      if (!earlier) out.push({ cls: 'first', text: 'First ' + FIRST_LABEL[reg] + ' plate' });
    }
    if (f.gapMs != null && f.gapMs < 3 * 60000) out.push({ cls: 'quick', text: 'Quick double!' });
    return out;
  }
  const badgesHTML = (list) => (list.length ? '<div class="find-badges">' + list.map((x) => '<span class="find-badge ' + x.cls + '">' + esc(x.text) + '</span>').join('') + '</div>' : '');

  /** What's worth knowing about one find: where, how far from home, and what came before. */
  function findFacts(game, recap, f, opts) {
    opts = opts || {};
    const p = PLATE_BY_ABBR[f.abbr];
    const rows = [];
    const l = f.loc;
    if (l) {
      const place = placeOf(l);
      rows.push(factRow('Spotted', place && place.city ? placeLabel(l) : (place && place.where ? 'In ' + regionName(place.where) : 'Location saved')));
      if (f.homeKm != null) {
        const home = p.country === 'Mexico' ? 'country' : p.country === 'Canada' ? 'province' : p.abbr === 'DC' ? 'district' : 'state';
        rows.push(factRow('From Home', f.inHome ? 'In its home ' + home : dist(f.homeKm) + ' away'));
      }
    }
    // The map card has room for three lines; it prefers who spotted it over the previous plate.
    if (opts.extras && f.note && f.note.by) rows.push(factRow('Spotted By', f.note.by));
    if (f.gapMs != null) rows.push(factRow('Previous Plate', plateName(f.prev) + ', ' + formatGap(f.gapMs).toLowerCase() + ' earlier'));
    return (opts.extras ? rows.slice(0, 3) : rows).join('');
  }

  function formatGap(ms) {
    const min = Math.round(ms / 60000);
    if (min < 1) return 'Seconds';
    if (min < 60) return min + ' min';
    return formatDuration(ms);
  }

  function knownSpotters() {
    const names = new Map();
    if (myName()) names.set(myName().toLowerCase(), myName());
    allGames(state).forEach((g) => Object.values(g.notes).forEach((n) => { if (n.by) names.set(n.by.toLowerCase(), n.by); }));
    return [...names.values()].sort((a, b) => a.localeCompare(b)).slice(0, 12);
  }

  function detailPage(gameId, abbr) {
    return {
      title: '',
      render() {
        const game = gameById(state, gameId);
        if (!game || !game.found[abbr]) {
          return '<div class="page-pad"><p class="group-footer">This plate is no longer marked as found.</p></div>';
        }
        const recap = computeRecap(game, Date.now());
        const f = recap.finds.find((x) => x.abbr === abbr);
        const p = PLATE_BY_ABBR[abbr];
        const note = game.notes[abbr] || {};
        const current = gameId === state.game.id;
        const spotters = knownSpotters().filter((n) => n !== note.by);
        const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
        const facts = findFacts(game, recap, f, {});
        return '<div class="page-pad">' +
          '<div class="detail-hero">' +
            '<span class="plate-art" style="--accent:var(--r-' + regionOf(p.abbr) + ')"><small>' + esc(p.nickname) + '</small><b>' + p.abbr + '</b><small>' + esc(p.name) + '</small></span>' +
            '<h2>' + esc(p.name) + (p.country !== 'US' ? ' <span class="tag">' + esc(p.country) + '</span>' : '') + '</h2>' +
            '<p>' + ord(f.n) + ' plate · Day ' + f.day + ' · ' + esc(fmtWhenShort(f.ts)) + '</p>' +
            badgesHTML(findBadges(recap, f)) +
          '</div>' +
          (f.loc ? miniMapHTML(game, recap, { focus: f.loc, abbr }) : '') +
          group(cell({ action: 'movePin', icon: 'pin', color: 'var(--accent)', label: f.loc ? 'Move Pin' : 'Add Location', value: f.loc && f.loc.moved ? 'Moved' : null, chevron: true }), null,
            !f.loc ? (state.settings.location ? 'The phone couldn’t get a GPS fix in time for this one. You can place it on the map.' : 'Turn on location in More › Settings to save where you spot plates, or place this one on the map.') : null) +
          (facts ? '<div class="cell-group facts">' + facts + '</div>' : '') +
          '<h3 class="group-header">Spotted By</h3>' +
          '<div class="cell-group pad">' +
            '<input class="field" id="spotBy" type="text" maxlength="30" placeholder="Who saw it first?" autocapitalize="words" autocomplete="off" autocorrect="off" enterkeyhint="done" value="' + esc(note.by || '') + '">' +
            (spotters.length ? '<div class="chips">' + spotters.map((n) => '<button type="button" class="chip" data-action="pickSpotter" data-name="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>' : '') +
          '</div>' +
          '<h3 class="group-header">Note</h3>' +
          '<div class="cell-group pad"><textarea class="field" id="spotNote" rows="2" maxlength="300" placeholder="A camper van? A funny bumper sticker?">' + esc(note.text || '') + '</textarea></div>' +
          (current ? group(cell({ action: 'unfind', label: 'Mark as Not Found', cls: 'destructive centered' })) : '') +
          '</div>';
      },
      mounted(el) {
        const by = el.querySelector('#spotBy'), text = el.querySelector('#spotNote');
        if (!by) return;
        const save = () => {
          const g = gameById(state, gameId);
          if (!g || !g.found[abbr]) return;
          const n = { by: by.value.trim().slice(0, 30), text: text.value.trim().slice(0, 300) };
          if (n.by || n.text) g.notes[abbr] = Object.assign(n.by ? { by: n.by } : {}, n.text ? { text: n.text } : {});
          else delete g.notes[abbr];
          saveQuiet();
        };
        by.addEventListener('input', save);
        text.addEventListener('input', save);
        by.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); by.blur(); } });
      },
      actions: {
        openMap: (el) => MapView.open({ gameId, abbr: el.dataset.abbr || abbr }),
        movePin: () => PinPicker.open(gameId, abbr),
        pickSpotter: (el) => {
          const input = document.getElementById('spotBy');
          input.value = el.dataset.name;
          input.dispatchEvent(new Event('input'));
          Sheet.refresh();
        },
        unfind: () => { Sheet.pop(); unfindPlate(abbr); },
      },
    };
  }

  function openDetail(gameId, abbr) {
    const page = detailPage(gameId, abbr);
    if (Sheet.isOpen()) Sheet.push(page); else Sheet.open(page);
  }


  /* ---------- Trip timeline ---------- */

  const speed = (kmh) => (kmh == null ? '—' : units() === 'km' ? Math.round(kmh) + ' km/h' : Math.round(kmh * 0.621371) + ' mph');
  const cityShort = (loc) => {
    const p = placeOf(loc);
    return p && p.city ? p.city.name + ', ' + p.city.region : fmtCoord(loc);
  };

  function timelinePage(gameId) {
    return {
      title: 'Timeline',
      render() {
        const game = gameById(state, gameId);
        if (!game) return '<div class="page-pad"><p class="group-footer">This game was deleted.</p></div>';
        const tl = buildTimeline(game);
        const a = tl.analysis;
        if (!tl.days.length) {
          return '<div class="page-pad"><div class="empty-big">' + ICON.car + '<h3>Your trip will show up here</h3><p>Drives, stops and the plates you spot along the way, day by day. Keep the app open while you ride to record the route.</p></div></div>';
        }
        const badges = (list) => list.length ? '<div class="tl-plates">' + list.map((x) =>
          '<button type="button" class="plate-badge small" data-region="' + regionOf(x) + '" data-action="detail" data-abbr="' + x + '" aria-label="' + esc(plateName(x)) + '">' + x + '</button>').join('') + '</div>' : '';
        const range = (it) => formatTime(it.start) + (it.end - it.start >= 60000 ? ' – ' + formatTime(it.end) : '');
        const row = (it) => {
          if (it.type === 'drive') {
            return '<div class="tl-item drive"><span class="tl-icon blue">' + ICON.car + '</span><div class="tl-body">' +
              '<strong>Drove ' + esc(dist(it.km)) + '</strong>' +
              '<span>' + esc(cityShort(it.from) + ' → ' + cityShort(it.to)) + '</span>' +
              '<small>' + esc(range(it) + ' · ' + formatGap(it.ms)) + '</small>' +
              badges(it.plates) + '</div></div>';
          }
          if (it.type === 'stop') {
            const night = it.kind === 'overnight';
            return '<div class="tl-item stop"><span class="tl-icon ' + (night ? 'indigo' : 'orange') + '">' + (night ? ICON.moon : ICON.cup) + '</span><div class="tl-body">' +
              '<strong>' + (night ? 'Overnight in ' : 'Stopped in ') + esc(cityShort(it)) + '</strong>' +
              '<small>' + esc(range(it) + ' · ' + formatGap(it.ms)) + '</small>' + badges(it.plates) + '</div></div>';
          }
          return '<div class="tl-item find"><span class="tl-icon green">' + ICON.check + '</span><div class="tl-body">' +
            '<strong>Spotted ' + esc(it.plates.map(plateName).join(', ')) + '</strong><small>' + esc(formatTime(it.start)) + '</small>' + badges(it.plates) + '</div></div>';
        };
        const start = tl.days[0].ts;
        return '<div class="page-pad">' +
          '<div class="tiles tl-summary">' +
            tile('Driving Time', a.drivingMs ? formatGap(a.drivingMs) : '—') +
            tile('Distance', dist(computeRecap(game, Date.now()).distanceKm)) +
          '</div>' +
          tl.days.map((d) => {
            const n = Math.round((startOfDay(d.ts) - startOfDay(start)) / 864e5) + 1;
            return '<h3 class="group-header">Day ' + n + ' · ' + esc(new Date(d.ts).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })) +
              '<span class="gh-right">' + esc((d.km >= 0.5 ? dist(d.km) + ' · ' : '') + d.plates + (d.plates === 1 ? ' plate' : ' plates')) + '</span></h3>' +
              '<div class="cell-group timeline">' + d.items.map(row).join('') + '</div>';
          }).join('') +
          '</div>';
      },
      actions: { detail: (el) => Sheet.push(detailPage(gameId, el.dataset.abbr)) },
    };
  }

  /* ---------- Trip recap ---------- */

  function tile(label, value, sub, cls) {
    return '<div class="tile' + (cls ? ' ' + cls : '') + '"><span class="tile-label">' + esc(label) + '</span><strong>' + esc(value) + '</strong>' +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  }

  function recapPage(gameId) {
    return {
      title: 'Trip Recap',
      render() {
        const game = gameById(state, gameId);
        if (!game) return '<div class="page-pad"><p class="group-footer">This game was deleted.</p></div>';
        const now = Date.now();
        const r = computeRecap(game, now);
        const c = 2 * Math.PI * 52;
        const tiles = [];
        if (r.distanceKm > 0.5) {
          const ca = r.regions.some((x) => !PLATE_BY_ABBR[x] || PLATE_BY_ABBR[x].country !== 'US');
          const word = ca ? (r.regions.length === 1 ? 'region' : 'regions') : (r.regions.length === 1 ? 'state' : 'states');
          tiles.push(tile('Distance', dist(r.distanceKm), r.regions.length ? 'through ' + r.regions.length + ' ' + word : ''));
        }
        if (r.bestDay && r.found > 1) tiles.push(tile('Best Day', r.bestDay.count + ' plates', new Date(r.bestDay.ts).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })));
        if (r.farthest && r.farthest.homeKm > 0) tiles.push(tile('Rarest Find', plateName(r.farthest.abbr), dist(r.farthest.homeKm) + ' from home'));
        if (r.fastest) tiles.push(tile('Quickest Pair', formatGap(r.fastest.ms), r.fastest.a + ' → ' + r.fastest.b));
        if (r.trip.topKmh) tiles.push(tile('Top Speed', speed(r.trip.topKmh)));
        if (r.trip.drivingMs) tiles.push(tile('Time Driving', formatGap(r.trip.drivingMs)));

        const missing = SORTED_PLATES.filter((p) => !game.found[p.abbr]);
        const status = game.endedAt ? 'Finished ' + formatFoundTime(game.endedAt, now) : r.complete ? 'All ' + TOTAL + ' found!' : 'In progress';
        return '<div class="page-pad">' +
          '<div class="recap-hero">' + pal(r.complete ? 'cool' : game.endedAt ? 'happy' : 'wink', 'recap-pal') +
            '<p class="eyebrow">' + esc(status) + '</p>' +
            '<h2>' + esc(game.name || 'Road Trip') + '</h2>' +
            '<p class="recap-dates">' + esc(fmtDateRange(r.startedAt, game.endedAt || (r.last && r.last.ts))) + '</p>' +
            (game.from || game.to ? '<p class="recap-dates">' + esc([game.from && game.from.name, game.to && game.to.name].map((x) => x || '…').join(' → ')) + '</p>' : '') +
            '<div class="recap-ring"><svg class="big-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-track"/>' +
              '<circle cx="60" cy="60" r="52" class="ring-fill" style="stroke-dasharray:' + c.toFixed(2) + ';stroke-dashoffset:' + (c * (1 - r.found / TOTAL)).toFixed(2) + '"/></svg>' +
              '<div class="stats-hero-text"><strong>' + r.found + '</strong><span>of ' + TOTAL + '</span></div></div>' +
          '</div>' +
          miniMapHTML(game, r, {}) +
          '<div class="tiles">' + tiles.join('') + '</div>' +
          (r.spotters.length > 1 ? group(r.spotters.map((sp, i) => statRow((i === 0 ? '🏆 ' : '') + sp.name, sp.count + (sp.count === 1 ? ' plate' : ' plates'))).join(''), 'Spotters') : '') +
          (r.found ? '<h3 class="group-header">Every Plate, in Order</h3><div class="cell-group">' + r.finds.map((f) =>
            '<button type="button" class="cell find-cell" data-action="detail" data-abbr="' + f.abbr + '">' +
              '<span class="find-n">' + f.n + '</span>' + badge(f.abbr) +
              '<span class="find-main"><span>' + esc(plateName(f.abbr)) + '</span><small>' + esc(formatFoundTime(f.ts, now) + (formatFoundTime(f.ts, now).includes(':') ? '' : ', ' + formatTime(f.ts)) + (f.loc ? ' · ' + placeLabel(f.loc, true) : '')) + '</small></span>' +
              '<span class="cell-chevron">' + ICON.chevronRight + '</span></button>').join('') + '</div>' : '') +
          (missing.length && missing.length < TOTAL ? '<h3 class="group-header">Still Missing (' + missing.length + ')</h3><div class="cell-group pad"><div class="badge-cloud">' +
            missing.map((p) => '<span class="plate-badge muted" title="' + esc(p.name) + '">' + p.abbr + '</span>').join('') + '</div></div>' : '') +
          '<div class="btn-stack">' +
            (r.found && (game.endedAt || r.complete) ? '<button type="button" class="btn primary" data-action="wrapped">' + ICON.play + 'Watch Trip Wrapped</button>' : '') +
            '<button type="button" class="btn ' + (r.found && (game.endedAt || r.complete) ? 'secondary' : 'primary') + '" data-action="shareImage">' + ICON.share + 'Share Recap Picture</button>' +
            '<button type="button" class="btn secondary" data-action="timeline">' + ICON.car + 'Day-by-Day Timeline</button>' +
          '</div>' +
          '</div>';
      },
      actions: {
        detail: (el) => Sheet.push(detailPage(gameId, el.dataset.abbr)),
        openMap: () => MapView.open({ gameId }),
        shareImage: () => shareRecapImage(gameId),
        wrapped: () => Wrapped.play(gameId),
        timeline: () => Sheet.push(timelinePage(gameId)),
      },
    };
  }

  /* Recap picture: drawn on a canvas so it can go to Messages or Photos. */
  async function shareRecapImage(gameId) {
    const game = gameById(state, gameId);
    if (!game) return;
    const r = computeRecap(game, Date.now());
    const W = 1080, H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const font = (w, s) => w + ' ' + s + 'px -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif';
    ctx.fillStyle = '#0e8f81'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.font = font(600, 34);
    ctx.fillText('THE LICENSE PLATE GAME', 72, 110);
    ctx.fillStyle = '#fff';
    ctx.font = font(800, 76);
    let title = game.name || 'Road Trip Recap';
    while (ctx.measureText(title).width > W - 144 && title.length > 4) title = title.slice(0, -2);
    if (title !== (game.name || 'Road Trip Recap')) title = title.trimEnd() + '…';
    ctx.fillText(title, 72, 200);
    ctx.font = font(500, 36);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillText(fmtDateRange(r.startedAt, game.endedAt || (r.last && r.last.ts)), 72, 256);
    ctx.font = font(800, 140);
    ctx.fillStyle = '#fff';
    ctx.fillText(String(r.found), 72, 420);
    const nw = ctx.measureText(String(r.found)).width;
    ctx.font = font(600, 48);
    ctx.fillText('of ' + TOTAL + ' plates', 72 + nw + 22, 420);

    drawTripMap(ctx, game, r, 60, 470, W - 120, 560, 36);

    // Stats
    const stats = [
      [r.days ? String(r.days) : '—', r.days === 1 ? 'day' : 'days'],
      [r.distanceKm > 0.5 ? dist(r.distanceKm).replace(/ (mi|km)$/, '') : String(r.regions.length || '—'), r.distanceKm > 0.5 ? (units() === 'km' ? 'km driven' : 'miles driven') : 'states seen'],
      [r.bestDay ? String(r.bestDay.count) : '0', 'best day'],
    ];
    stats.forEach(([v, l], i) => {
      const x = 72 + i * ((W - 144) / 3);
      ctx.fillStyle = '#fff'; ctx.font = font(800, 72); ctx.fillText(v, x, 1150);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = font(600, 32); ctx.fillText(l, x, 1196);
    });
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.font = font(500, 30);
    const extra = r.farthest && r.farthest.homeKm > 0 ? 'Farthest from home: ' + plateName(r.farthest.abbr) + ' (' + dist(r.farthest.homeKm) + ')' : r.complete ? 'Found every plate!' : '';
    if (extra) ctx.fillText(extra, 72, 1282);

    await shareCanvas(cv, fileSlug(game) + '-recap.png', game.name || 'Road Trip Recap');
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /* ---------- Trip Wrapped: a story-style recap that plays on every phone when a trip is finished ---------- */

  const isNight = (ts) => { const h = new Date(ts).getHours(); return h >= 20 || h < 6; };
  const listNames = (a) => (a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  /** Fun titles for the people on the trip. With several spotters everyone gets one; nobody gets more than two. */
  function computeAwards(r, fallbackName) {
    const finds = r.finds;
    if (!finds.length) return [];
    const me = fallbackName || 'You';
    const who = (f) => (f.note && f.note.by) || me;
    const people = [...new Set(finds.map(who))];
    const tally = (pred) => { const m = new Map(); finds.forEach((f) => { if (pred(f)) m.set(who(f), (m.get(who(f)) || 0) + 1); }); return m; };
    const top = (m) => { let best = null; m.forEach((v, k) => { if (!best || v > best[1]) best = [k, v]; }); return best; };
    const plates = (n) => n + (n === 1 ? ' plate' : ' plates');
    const out = [];
    const add = (id, icon, title, name, why) => out.push({ id, icon, title, who: name, why });

    const all = top(tally(() => true));
    add('eagle', '🦅', 'Eagle Eye', all[0], plates(all[1]) + ' spotted');
    add('early', '🐓', 'Early Bird', who(finds[0]), 'Spotted the first plate, ' + plateName(finds[0].abbr));
    if (finds.length > 1 && r.finished) {
      const l = finds[finds.length - 1];
      add('closer', '🏁', 'The Closer', who(l), 'Found the last plate, ' + plateName(l.abbr));
    }
    if (r.farthest && r.farthest.homeKm > 80) add('hauler', '🚚', 'Long Hauler', who(r.farthest), plateName(r.farthest.abbr) + ', ' + dist(r.farthest.homeKm) + ' from home');
    const night = top(tally((f) => isNight(f.ts)));
    if (night) add('owl', '🦉', 'Night Owl', night[0], plates(night[1]) + ' after dark');
    if (r.fastest && r.fastest.ms <= 5 * 60000) {
      const f = finds.find((x) => x.abbr === r.fastest.b);
      add('quick', '⚡', 'Quick Draw', who(f), 'Two plates in ' + (r.fastest.ms < 60000 ? 'seconds' : formatGap(r.fastest.ms)));
    }
    const intl = top(tally((f) => PLATE_BY_ABBR[f.abbr].country !== 'US'));
    if (intl) add('globe', '🌎', 'Globetrotter', intl[0], 'Spotted ' + listNames(finds.filter((f) => who(f) === intl[0] && PLATE_BY_ABBR[f.abbr].country !== 'US').map((f) => plateName(f.abbr))));

    if (people.length < 2) return out.slice(0, 5);
    const per = new Map(people.map((p) => [p, 0]));
    const kept = [];
    out.forEach((a) => { if (per.get(a.who) < 2) { kept.push(a); per.set(a.who, per.get(a.who) + 1); } });
    const counts = tally(() => true);
    people.forEach((p) => {
      if (!per.get(p)) kept.push({ id: 'copilot', icon: '🧭', title: 'Trusty Co-Pilot', who: p, why: plates(counts.get(p)) + ' and great company' });
    });
    // Keep it to one screen: everyone's first title comes first.
    const firsts = [], seconds = [], had = new Set();
    kept.forEach((a) => { if (had.has(a.who)) seconds.push(a); else { had.add(a.who); firsts.push(a); } });
    return firsts.concat(seconds).slice(0, Math.max(6, firsts.length));
  }

  /** "33 states, DC, Ontario and Mexico" */
  function foundBreakdown(game) {
    const f = Object.keys(game.found);
    const states = f.filter((a) => PLATE_BY_ABBR[a].country === 'US' && a !== 'DC').length;
    const parts = [];
    if (states) parts.push(states + (states === 1 ? ' state' : ' states'));
    if (game.found.DC) parts.push('DC');
    const ca = f.filter((a) => PLATE_BY_ABBR[a].country === 'Canada').map(plateName).sort();
    ca.forEach((n) => parts.push(n));
    if (game.found.MX) parts.push('Mexico');
    return listNames(parts);
  }

  /* Canvas helpers shared by the recap picture and the postcard. */
  function drawTripMap(ctx, game, r, mx, my, mw, mh, radius) {
    ctx.save();
    roundRect(ctx, mx, my, mw, mh, radius);
    ctx.fillStyle = '#d8e9f8'; ctx.fill();
    ctx.clip();
    const b = interestBounds(r);
    const bw = (b[2] - b[0]) * 1.15, bh = (b[3] - b[1]) * 1.15;
    const k = Math.min(mw / bw, mh / bh);
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    ctx.translate(mx + mw / 2 - cx * k, my + mh / 2 - cy * k);
    ctx.scale(k, k);
    const found = new Set(Object.keys(game.found));
    Geo.regions().forEach((reg) => {
      const path = new Path2D(Geo.pathFor(reg.code));
      ctx.fillStyle = found.has(reg.code) ? '#7fd99a' : PLATE_BY_ABBR[reg.code] ? '#ffffff' : '#ecebe6';
      ctx.fill(path);
      ctx.strokeStyle = '#a9a59a'; ctx.lineWidth = 1.2 / k; ctx.stroke(path);
    });
    ctx.fillStyle = '#b5d3ee';
    Geo.lakePaths().forEach((d) => ctx.fill(new Path2D(d)));
    if (r.route.length > 1) {
      ctx.strokeStyle = '#12a594'; ctx.lineWidth = 5 / k; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.stroke(new Path2D(routePath(r.route)));
    }
    r.finds.forEach((f) => {
      if (!f.loc) return;
      const [x, y] = Geo.project(f.loc.lon, f.loc.lat);
      ctx.beginPath(); ctx.arc(x, y, 9 / k, 0, Math.PI * 2);
      ctx.fillStyle = '#f2455a'; ctx.fill();
      ctx.lineWidth = 3 / k; ctx.strokeStyle = '#fff'; ctx.stroke();
    });
    ctx.restore();
  }
  const canvasFont = (w, s, italic) => (italic ? 'italic ' : '') + w + ' ' + s + 'px ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
  async function shareCanvas(cv, fileName, title) {
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    if (!blob) { toast({ text: 'Couldn’t make the picture.' }); return; }
    const file = new File([blob], fileName, { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast({ text: 'Picture saved', icon: 'check' });
  }
  const fileSlug = (game) => (game.name || 'road-trip').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'road-trip';

  async function palImage(mood) {
    const svg = pal(mood).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="378" height="264" ').replace('class="pal-sh"', 'fill="#0b7d71"');
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    try { await img.decode(); return img; } catch (e) { return null; }
  }

  /** A vintage-style postcard of the trip: "Greetings from…", the map, a stamp and a postmark. */
  async function drawPostcard(game) {
    const r = computeRecap(game, Date.now());
    const W = 1500, H = 1000, INK = '#26215c';
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fbf6ea'; ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 5; ctx.strokeStyle = INK;
    roundRect(ctx, 34, 34, W - 68, H - 68, 30); ctx.stroke();

    // Greetings from… and the trip name in big sticker letters.
    ctx.fillStyle = '#f2455a';
    ctx.font = canvasFont(800, 60, true);
    ctx.fillText('Greetings from', 86, 150);
    const name = (game.name || 'The Open Road').toUpperCase();
    const maxW = 860;
    let lines = [name], size = 150;
    const fits = (ls, s) => { ctx.font = canvasFont(900, s); return ls.every((l) => ctx.measureText(l).width <= maxW); };
    while (size > 96 && !fits(lines, size)) size -= 6;
    if (!fits(lines, size)) {
      const words = name.split(/\s+/);
      let best = null;
      for (let i = 1; i < words.length; i++) {
        const ls = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
        ctx.font = canvasFont(900, 100);
        const w = Math.max(...ls.map((l) => ctx.measureText(l).width));
        if (!best || w < best.w) best = { ls, w };
      }
      lines = best ? best.ls : lines;
      size = 110;
      while (size > 40 && !fits(lines, size)) size -= 4;
    }
    ctx.font = canvasFont(900, size);
    ctx.lineJoin = 'round';
    let y = 150 + size * 0.95 + 10;
    lines.forEach((l) => {
      ctx.fillStyle = INK; ctx.fillText(l, 86 + 7, y + 9);
      ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.strokeText(l, 86, y);
      ctx.fillStyle = '#14b8a6'; ctx.fillText(l, 86, y);
      y += size * 1.02;
    });
    const mapTop = Math.min(Math.max(y - size * 0.3 + 18, 330), 470);
    drawTripMap(ctx, game, r, 86, mapTop, 860, H - 86 - mapTop, 26);
    ctx.lineWidth = 5; ctx.strokeStyle = INK;
    roundRect(ctx, 86, mapTop, 860, H - 86 - mapTop, 26); ctx.stroke();

    // Stamp with a perforated edge, the mascot and the plate count.
    const sx = 1150, sy = 84, sw = 260, sh = 300;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = '#fbf6ea';
    for (let i = 0; i <= 13; i++) {
      [[sx + (i * sw) / 13, sy], [sx + (i * sw) / 13, sy + sh]].forEach(([x, yy]) => { ctx.beginPath(); ctx.arc(x, yy, 8, 0, Math.PI * 2); ctx.fill(); });
    }
    for (let i = 0; i <= 15; i++) {
      [[sx, sy + (i * sh) / 15], [sx + sw, sy + (i * sh) / 15]].forEach(([x, yy]) => { ctx.beginPath(); ctx.arc(x, yy, 8, 0, Math.PI * 2); ctx.fill(); });
    }
    ctx.fillStyle = '#14b8a6'; ctx.fillRect(sx + 22, sy + 22, sw - 44, sh - 44);
    const img = await palImage(r.complete ? 'cool' : 'happy');
    if (img) ctx.drawImage(img, sx + 38, sy + 58, sw - 76, (sw - 76) * 88 / 126);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.font = canvasFont(900, 30); ctx.fillText('PLATE GAME', sx + sw / 2, sy + sh - 74);
    ctx.font = canvasFont(800, 26); ctx.fillText(r.found + ' / ' + TOTAL, sx + sw / 2, sy + sh - 40);
    ctx.textAlign = 'left';

    // Postmark: a ring with the finish date, and wavy cancel lines across the stamp.
    const px = 1080, py = 330, pr = 92;
    ctx.save();
    ctx.globalAlpha = 0.6; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, pr - 14, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = canvasFont(800, 22); ctx.fillText(r.finished ? 'FINISHED' : 'ON THE ROAD', px, py - 26);
    const end = new Date(game.endedAt || (r.last && r.last.ts) || Date.now());
    ctx.font = canvasFont(900, 34); ctx.fillText(end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase(), px, py + 12);
    ctx.font = canvasFont(800, 22); ctx.fillText(String(end.getFullYear()), px, py + 44);
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let x = px + pr + 14; x <= 1440; x += 6) {
        const yy = py + 34 + i * 26 + Math.sin((x - px) / 22) * 8;
        if (x === px + pr + 14) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign = 'left';

    // The "address" side: the numbers, written on ruled lines.
    const lx = 1000, lw = 420;
    let ly = 520;
    ctx.fillStyle = '#f2455a'; ctx.font = canvasFont(900, 120);
    ctx.fillText(String(r.found), lx, ly);
    const nw = ctx.measureText(String(r.found)).width;
    ctx.fillStyle = INK; ctx.font = canvasFont(800, 38);
    ctx.fillText('of ' + TOTAL + ' plates', lx + nw + 16, ly);
    const facts = [];
    const bits = [];
    if (r.distanceKm > 0.5) bits.push(dist(r.distanceKm));
    if (r.days) bits.push(r.days + (r.days === 1 ? ' day' : ' days'));
    if (bits.length) facts.push(bits.join(' · '));
    if (game.from || game.to) facts.push([game.from && game.from.name, game.to && game.to.name].map((x) => x || '…').join(' → '));
    if (r.spotters.length > 1) facts.push('Top spotter: ' + r.spotters[0].name);
    else if (r.farthest && r.farthest.homeKm > 80) facts.push('Farthest: ' + plateName(r.farthest.abbr));
    facts.push(fmtDateRange(r.startedAt, game.endedAt || (r.last && r.last.ts)));
    ly += 40;
    facts.slice(0, 4).forEach((t) => {
      ly += 78;
      ctx.font = canvasFont(700, 32);
      let s = t;
      while (ctx.measureText(s).width > lw && s.length > 4) s = s.slice(0, -2);
      if (s !== t) s = s.trimEnd() + '…';
      ctx.fillStyle = INK; ctx.fillText(s, lx, ly - 14);
      ctx.fillStyle = 'rgba(38,33,92,.25)'; ctx.fillRect(lx, ly, lw, 3);
    });
    ctx.fillStyle = 'rgba(38,33,92,.55)'; ctx.font = canvasFont(800, 22);
    ctx.textAlign = 'right';
    ctx.fillText('THE LICENSE PLATE GAME', W - 86, H - 64);
    ctx.textAlign = 'left';
    return cv;
  }

  /** The map for the "Your road" card: the route draws itself and the pins pop in, in order. */
  function storyMapSVG(game, r) {
    if (!Geo.ready()) return '';
    const b = interestBounds(r);
    const aspect = 1.05;
    let vw = (b[2] - b[0]) * 1.18, vh = (b[3] - b[1]) * 1.18;
    if (vw / vh > aspect) vh = vw / aspect; else vw = vh * aspect;
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    const vb = [cx - vw / 2, cy - vh / 2, vw, vh].map((v) => v.toFixed(1)).join(' ');
    const sc = vw / 320;
    const pts = r.finds.filter((f) => f.loc);
    const step = pts.length > 1 ? 2200 / (pts.length - 1) : 0;
    const pins = pts.map((f, i) => {
      const [x, y] = Geo.project(f.loc.lon, f.loc.lat);
      return '<circle class="wr-pin" style="animation-delay:' + Math.round(500 + i * step) + 'ms" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (5 * sc).toFixed(2) + '" stroke-width="' + (2 * sc).toFixed(2) + '"/>';
    }).join('');
    return '<svg class="wr-map" viewBox="' + vb + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect class="map-sea" x="-3000" y="-3000" width="6000" height="6000"/>' +
      baseMapSVG(new Set(Object.keys(game.found))) +
      (r.route.length > 1 ? '<path class="wr-route" pathLength="1" d="' + routePath(r.route) + '" stroke-width="' + (3 * sc).toFixed(2) + '"/>' : '') +
      pins + '</svg>';
  }

  const Wrapped = (function () {
    const SEEN_KEY = 'plateSpotter.wrapSeen';
    let seen = null;
    try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null'); } catch (e) { seen = null; }
    if (!seen || typeof seen !== 'object' || Array.isArray(seen)) {
      // First start with this feature: trips that were already finished don't play by themselves.
      seen = {};
      try { allGames(state).forEach((g) => { if (g && g.endedAt) seen[g.id] = g.endedAt; }); } catch (e) { /* ignore */ }
      saveSeen();
    }
    function saveSeen() { try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) { /* ignore */ } }

    let layer = null, cards = [], idx = 0, gameId = null, paused = false, holdTimer = null, held = false, downAt = null;
    let postcard = null, postcardFor = null, readyAt = Date.now() + 1200, countAnim = 0;

    const STORY_MS = 6500;

    function buildCards(game) {
      const r = computeRecap(game, Date.now());
      const list = [];
      const name = game.name || 'Road Trip';
      const route = game.from || game.to ? [game.from && game.from.name, game.to && game.to.name].map((x) => x || '…').join(' → ') : '';

      // 1. The finish line
      let checks = '';
      for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) if ((row + col) % 2 === 0) checks += '<rect x="' + (col * 10) + '" y="' + (row * 10) + '" width="10" height="10"/>';
      list.push({
        theme: 'finish',
        html: '<div class="wr-flag"><svg viewBox="-6 -4 74 92" aria-hidden="true"><rect class="pole" x="-4" y="-2" width="5" height="92" rx="2.5"/>' +
            '<g class="cloth"><rect x="1" y="0" width="60" height="40" fill="#fff" stroke="#26215c" stroke-width="2.5"/><g fill="#26215c" transform="translate(1 0)">' + checks + '</g></g></svg></div>' +
          '<p class="wr-kicker">' + (r.complete ? 'All ' + TOTAL + ' plates!' : 'Trip finished') + '</p>' +
          '<h1 class="wr-title">That’s a wrap!</h1>' +
          '<p class="wr-sub">' + esc(name) + '</p>' +
          '<p class="wr-meta">' + esc(fmtDateRange(r.startedAt, game.endedAt || (r.last && r.last.ts))) + (route ? '<br>' + esc(route) : '') + '</p>' +
          '<div class="wr-pal-wrap">' + pal(r.complete ? 'cool' : 'happy', 'wr-pal') + '</div>' +
          '<div class="wr-finishline" aria-hidden="true"></div>',
        enter() { setTimeout(() => { if (layer && cards[idx] === this) confetti(); }, 450); },
      });

      // 2. The count
      const c = 2 * Math.PI * 52;
      list.push({
        theme: 'count',
        html: '<p class="wr-kicker">Plates found</p>' +
          '<div class="wr-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="track"/>' +
            '<circle cx="60" cy="60" r="52" class="fill" style="stroke-dasharray:' + c.toFixed(2) + ';stroke-dashoffset:' + c.toFixed(2) + '" data-to="' + (c * (1 - r.found / TOTAL)).toFixed(2) + '"/></svg>' +
            '<div class="wr-ring-text"><strong class="wr-num" data-to="' + r.found + '">0</strong><span>of ' + TOTAL + '</span></div></div>' +
          '<p class="wr-line">' + (r.complete ? 'Every single plate. Legendary.' : esc(foundBreakdown(game))) + '</p>' +
          '<p class="wr-soft">' + (r.complete ? 'You cleared the whole board' : 'That’s ' + r.percent + '% of the board') + '</p>',
        enter(el) {
          const num = el.querySelector('.wr-num'), ring = el.querySelector('.fill');
          const to = +num.dataset.to, t0 = performance.now(), dur = reduceMotion() ? 0 : 1400;
          requestAnimationFrame(() => { ring.style.strokeDashoffset = ring.dataset.to; });
          const my = ++countAnim;
          const step = (t) => {
            if (my !== countAnim) return;
            const p = dur ? Math.min(1, (t - t0) / dur) : 1;
            num.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        },
      });

      // 3. The road
      const chips = [];
      if (r.distanceKm > 0.5) chips.push([dist(r.distanceKm), 'driven']);
      if (r.days) chips.push([String(r.days), r.days === 1 ? 'day' : 'days']);
      if (r.regions.length) chips.push([String(r.regions.length), r.regions.some((x) => !PLATE_BY_ABBR[x] || PLATE_BY_ABBR[x].country !== 'US') ? (r.regions.length === 1 ? 'region' : 'regions') : (r.regions.length === 1 ? 'state' : 'states')]);
      else if (r.trip.drivingMs) chips.push([formatGap(r.trip.drivingMs), 'on the road']);
      if (Geo.ready()) {
        list.push({
          theme: 'road',
          html: '<p class="wr-kicker">' + (r.located ? 'Where you found them' : 'Your board') + '</p>' +
            '<h2 class="wr-h2">' + (r.distanceKm > 0.5 ? esc(dist(r.distanceKm)) + ' of road' : r.located ? r.located + (r.located === 1 ? ' pin' : ' pins') + ' on the map' : 'Every plate you found') + '</h2>' +
            '<div class="wr-map-frame">' + storyMapSVG(game, r) + '</div>' +
            (chips.length ? '<div class="wr-chips">' + chips.slice(0, 3).map(([v, l]) => '<span><strong>' + esc(v) + '</strong>' + esc(l) + '</span>').join('') + '</div>' : ''),
          enter(el) { requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('go'))); },
        });
      }

      // 4. First and last
      if (r.first) {
        const line = (f) => esc('Day ' + f.day + ' · ' + formatTime(f.ts) + (f.loc ? ' · ' + placeLabel(f.loc, true) : ''));
        const one = r.found === 1;
        list.push({
          theme: 'bookends',
          html: '<p class="wr-kicker">' + (one ? 'Your one and only' : 'It all started with') + '</p>' +
            '<div class="wr-bookend">' + badge(r.first.abbr, 'wr-badge') + '<div><strong>' + esc(plateName(r.first.abbr)) + '</strong><small>' + line(r.first) + '</small></div></div>' +
            (one ? '' : '<p class="wr-kicker second">…and ' + (r.finished ? 'ended' : 'so far ends') + ' with</p>' +
              '<div class="wr-bookend late">' + badge(r.last.abbr, 'wr-badge') + '<div><strong>' + esc(plateName(r.last.abbr)) + '</strong><small>' + esc('Plate #' + r.last.n + ' · ') + line(r.last) + '</small></div></div>'),
        });
      }

      // 5. Highlights
      const hi = [];
      if (r.bestDay && r.found > 2) hi.push(['🔥', 'Best day', r.bestDay.count + ' plates on ' + new Date(r.bestDay.ts).toLocaleDateString(undefined, { weekday: 'long' })]);
      if (r.farthest && r.farthest.homeKm > 80) hi.push(['💎', 'Rarest find', plateName(r.farthest.abbr) + ', ' + dist(r.farthest.homeKm) + ' from home']);
      if (r.fastest && r.fastest.ms < 30 * 60000) hi.push(['⚡', 'Quickest pair', r.fastest.a + ' and ' + r.fastest.b + ', ' + (r.fastest.ms < 60000 ? 'seconds apart' : formatGap(r.fastest.ms) + ' apart')]);
      if (r.longest && r.longest.ms >= 45 * 60000) hi.push(['🏜️', 'Longest dry spell', formatGap(r.longest.ms) + ' between ' + r.longest.a + ' and ' + r.longest.b]);
      if (r.busiestHour != null && r.busiestCount > 1) hi.push(['⏰', 'Prime time', formatHourRange(r.busiestHour) + ', ' + r.busiestCount + ' plates']);
      if (hi.length >= 2) {
        list.push({
          theme: 'highlights',
          html: '<p class="wr-kicker">The highlights</p><h2 class="wr-h2">Moments that mattered</h2>' +
            '<div class="wr-rows">' + hi.slice(0, 4).map(([ic, l, v], i) => '<div class="wr-row" style="animation-delay:' + (250 + i * 260) + 'ms"><span class="wr-ic">' + ic + '</span><div><small>' + esc(l) + '</small><strong>' + esc(v) + '</strong></div></div>').join('') + '</div>',
        });
      }

      // 6. The awards
      const awards = computeAwards(r, myName() || 'You');
      if (awards.length) {
        const solo = new Set(awards.map((a) => a.who)).size < 2;
        list.push({
          theme: 'awards',
          html: '<p class="wr-kicker">' + (solo ? 'Your titles' : 'The awards ceremony') + '</p><h2 class="wr-h2">' + (solo ? 'Look at you go' : 'And the winners are…') + '</h2>' +
            '<div class="wr-awards">' + awards.map((a, i) => '<div class="wr-award" style="animation-delay:' + (300 + i * 320) + 'ms"><span class="wr-medal">' + a.icon + '</span>' +
              '<div><strong>' + esc(a.title) + '</strong>' + (solo && a.who === 'You' ? '' : '<em>' + esc(a.who) + '</em>') + '<small>' + esc(a.why) + '</small></div></div>').join('') + '</div>',
        });
      }

      // 7. The postcard
      list.push({
        theme: 'postcard', hold: true,
        html: '<p class="wr-kicker">Wish you were here</p><h2 class="wr-h2">Your trip postcard</h2>' +
          '<div class="wr-postcard"><div class="wr-postcard-wait">Writing your postcard…</div></div>' +
          '<div class="wr-actions">' +
            '<button type="button" class="btn primary" data-wr="share">' + ICON.share + 'Share Postcard</button>' +
            '<div class="wr-actions-row"><button type="button" class="btn secondary" data-wr="replay">' + ICON.restore + 'Watch Again</button>' +
            '<button type="button" class="btn secondary" data-wr="recap">' + ICON.trophy + 'Full Recap</button></div>' +
          '</div>',
        async enter(el) {
          const holder = el.querySelector('.wr-postcard');
          try {
            if (!postcard || postcardFor !== gameId + ':' + game.endedAt) { postcard = await drawPostcard(game); postcardFor = gameId + ':' + game.endedAt; }
            if (!layer || !holder.isConnected) return;
            const img = new Image();
            img.alt = 'Trip postcard';
            img.src = postcard.toDataURL('image/png');
            holder.innerHTML = '';
            holder.appendChild(img);
          } catch (e) { holder.innerHTML = '<div class="wr-postcard-wait">Couldn’t draw the postcard.</div>'; }
        },
      });
      return list;
    }

    function ensureLayer() {
      if (layer) return;
      layer = document.createElement('div');
      layer.className = 'wrapped';
      layer.setAttribute('role', 'dialog');
      layer.setAttribute('aria-modal', 'true');
      layer.setAttribute('aria-label', 'Trip Wrapped');
      layer.innerHTML = '<div class="wr-top"><div class="wr-bars"></div><button type="button" class="wr-close" aria-label="Close">' + ICON.close + '</button></div><div class="wr-stage"></div>';
      document.body.appendChild(layer);
      layer.querySelector('.wr-close').addEventListener('click', close);
      const stage = layer.querySelector('.wr-stage');
      stage.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, a')) return;
        downAt = { x: e.clientX, y: e.clientY };
        held = false;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => { held = true; setPaused(true); }, 260);
      });
      const up = (e, cancel) => {
        if (!downAt) return;
        clearTimeout(holdTimer);
        const start = downAt;
        downAt = null;
        if (held) { held = false; setPaused(false); return; }
        if (cancel) return;
        if (e.clientY - start.y > 90 && Math.abs(e.clientX - start.x) < 80) { close(); return; }
        if (e.clientX < layer.clientWidth * 0.3) go(idx - 1); else go(idx + 1);
      };
      stage.addEventListener('pointerup', (e) => up(e, false));
      stage.addEventListener('pointercancel', (e) => up(e, true));
      stage.addEventListener('click', (e) => {
        const b = e.target.closest('[data-wr]');
        if (!b) return;
        const a = b.dataset.wr;
        if (a === 'replay') go(0);
        else if (a === 'recap') { const id = gameId; close(); if (Sheet.isOpen()) Sheet.push(recapPage(id)); else Sheet.open(recapPage(id)); }
        else if (a === 'share') {
          const g = gameById(state, gameId);
          if (g) (postcard ? Promise.resolve(postcard) : drawPostcard(g)).then((cv) => shareCanvas(cv, fileSlug(g) + '-postcard.png', g.name || 'Road Trip Postcard'));
        }
      });
      layer.querySelector('.wr-bars').addEventListener('animationend', (e) => {
        if (e.target.classList.contains('wr-fill') && !paused) go(idx + 1);
      });
      document.addEventListener('keydown', (e) => {
        if (!layer || layer.hidden) return;
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowRight') go(idx + 1);
        else if (e.key === 'ArrowLeft') go(idx - 1);
      });
      document.addEventListener('visibilitychange', () => { if (layer && !layer.hidden) setPaused(document.visibilityState === 'hidden'); });
    }

    function setPaused(p) {
      paused = p;
      if (layer) layer.classList.toggle('paused', p);
    }

    function go(i) {
      if (!layer || layer.hidden) return;
      if (i >= cards.length) { if (cards[idx] && cards[idx].hold) return; i = cards.length - 1; }
      if (i < 0) i = 0;
      idx = i;
      const card = cards[i];
      layer.dataset.theme = card.theme;
      const bars = layer.querySelector('.wr-bars');
      bars.innerHTML = cards.map((c, j) => '<span class="wr-seg' + (j < i ? ' done' : '') + '">' +
        (j === i ? '<i class="' + (c.hold ? 'wr-full' : 'wr-fill') + '" style="animation-duration:' + STORY_MS + 'ms"></i>' : '') + '</span>').join('');
      const stage = layer.querySelector('.wr-stage');
      const el = document.createElement('div');
      el.className = 'wr-card wr-card-' + card.theme;
      el.innerHTML = card.html;
      stage.innerHTML = '';
      stage.appendChild(el);
      setPaused(false);
      try { if (card.enter) card.enter(el); } catch (e) { /* a card that can't animate still shows */ }
    }

    function play(id) {
      const game = gameById(state, id);
      if (!game || !foundCount(game)) return false;
      ensureLayer();
      gameId = id;
      if (game.endedAt) { seen[id] = game.endedAt; saveSeen(); }
      cards = buildCards(game);
      layer.hidden = false;
      document.documentElement.classList.add('wrapped-open');
      requestAnimationFrame(() => layer.classList.add('open'));
      try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {}); } catch (e) { /* ignore */ }
      go(0);
      return true;
    }

    function close() {
      if (!layer || layer.hidden) return;
      clearTimeout(holdTimer);
      countAnim++;
      layer.classList.remove('open');
      document.documentElement.classList.remove('wrapped-open');
      const l = layer;
      setTimeout(() => { if (!l.classList.contains('open')) { l.hidden = true; l.querySelector('.wr-stage').innerHTML = ''; } }, reduceMotion() ? 0 : 260);
    }

    /** Plays a trip's Wrapped once, the first time this phone sees that it was finished. */
    function maybeAuto() {
      if (isOpen() || document.visibilityState === 'hidden' || Date.now() < readyAt) return;
      if (!$('alertLayer').hidden) return;
      const due = allGames(state).filter((g) => g && g.endedAt && seen[g.id] !== g.endedAt && foundCount(g) > 0)
        .sort((a, b) => b.endedAt - a.endedAt);
      if (!due.length) return;
      // Only the newest plays; older ones are marked as seen (they can still be replayed).
      due.slice(1).forEach((g) => { seen[g.id] = g.endedAt; });
      saveSeen();
      // A trip finished more than two weeks ago doesn't need a surprise replay.
      if (Date.now() - due[0].endedAt > 14 * 864e5) { seen[due[0].id] = due[0].endedAt; saveSeen(); return; }
      play(due[0].id);
    }
    const isOpen = () => !!layer && !layer.hidden;
    return { play, close, maybeAuto, isOpen, markSeen(id, t) { seen[id] = t; saveSeen(); }, unseen: (g) => !!(g && g.endedAt && seen[g.id] !== g.endedAt) };
  })();

  /* ---------- My Games ---------- */

  function gameSummary(g, now) {
    const n = foundCount(g);
    const r = { found: n, dates: '' };
    const finds = Object.values(g.found);
    const start = finds.length ? Math.min(...finds, g.startedAt || Infinity) : g.startedAt;
    const end = g.endedAt || (finds.length ? Math.max(...finds) : null);
    r.dates = start ? fmtDateRange(start, end) : 'Not started';
    r.status = g.endedAt ? 'Finished' : n === TOTAL ? 'Complete' : '';
    void now;
    return r;
  }

  function gameCell(g, current, now) {
    const s = gameSummary(g, now);
    return '<button type="button" class="cell game-cell" data-action="game" data-id="' + g.id + '">' +
      '<span class="game-ring">' + miniRing(s.found) + '</span>' +
      '<span class="find-main"><span>' + esc(g.name || 'Untitled Game') +
        (current ? ' <span class="tag blue">Playing</span>' : '') + (s.status ? ' <span class="tag green">' + s.status + '</span>' : '') + '</span>' +
        '<small>' + s.found + ' of ' + TOTAL + ' · ' + esc(s.dates) + '</small></span>' +
      '<span class="cell-chevron">' + ICON.chevronRight + '</span></button>';
  }
  function miniRing(n) {
    const c = 2 * Math.PI * 15;
    return '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="ring-track"/><circle cx="18" cy="18" r="15" class="ring-fill" style="stroke-dasharray:' +
      c.toFixed(2) + ';stroke-dashoffset:' + (c * (1 - n / TOTAL)).toFixed(2) + '"/></svg>';
  }

  const gamesPage = {
    title: 'My Games',
    render() {
      const now = Date.now();
      const others = allGames(state).slice(1);
      return '<div class="page-pad">' +
        group(cell({ action: 'newGame', icon: 'plus', color: 'var(--blue)', label: 'New Game' }), null,
          'Starts a fresh game. Your current game is kept here, so you can come back to it anytime.') +
        group(gameCell(state.game, true, now), 'Playing Now') +
        (others.length ? group(others.map((g) => gameCell(g, false, now)).join(''), 'Saved Games') : '<p class="group-footer">Games you finish or set aside will show up here.</p>') +
        '</div>';
    },
    actions: {
      newGame: newGameFlow,
      game: (el) => Sheet.push(gamePage(el.dataset.id)),
    },
  };

  function gamePage(id) {
    return {
      get title() { const g = gameById(state, id); return g ? g.name || 'Untitled Game' : 'Game'; },
      render() {
        const g = gameById(state, id);
        if (!g) return '<div class="page-pad"><p class="group-footer">This game was deleted.</p></div>';
        const now = Date.now();
        const current = g.id === state.game.id;
        const s = gameSummary(g, now);
        const r = computeRecap(g, now);
        return '<div class="page-pad">' +
          miniMapHTML(g, r, {}) +
          group(
            statRow('Plates Found', s.found + ' of ' + TOTAL, r.percent + '%') +
            statRow('Dates', s.dates) +
            (r.distanceKm > 0.5 ? statRow('Distance', dist(r.distanceKm)) : '') +
            statRow('Status', current ? (g.endedAt ? 'Playing · finished' : 'Playing now') : g.endedAt ? 'Finished' : 'Set aside')) +
          group(
            (!current ? cell({ action: 'play', icon: 'play', color: 'var(--green)', label: 'Play This Game' }) : '') +
            (g.endedAt && s.found ? cell({ action: 'wrapped', icon: 'play', color: 'var(--pink)', label: 'Watch Trip Wrapped' }) : '') +
            cell({ action: 'recap', icon: 'trophy', color: 'var(--orange)', label: 'Trip Recap', chevron: true }) +
            cell({ action: 'map', icon: 'map', color: 'var(--teal)', label: 'Trip Map' }) +
            cell({ action: 'rename', icon: 'pencil', color: 'var(--gray)', label: 'Rename', value: g.name || 'None' }) +
            (current && !g.endedAt && s.found ? cell({ action: 'finish', icon: 'flag', color: 'var(--indigo)', label: 'Finish Trip' }) : '') +
            (g.endedAt ? cell({ action: 'resume', icon: 'restore', color: 'var(--indigo)', label: 'Resume Trip' }) : '')) +
          '<div class="danger-zone">' + group(cell({ action: 'delete', label: 'Delete Game', cls: 'destructive centered' })) + '</div>' +
          '</div>';
      },
      actions: {
        openMap: () => MapView.open({ gameId: id }),
        map: () => MapView.open({ gameId: id }),
        recap: () => Sheet.push(recapPage(id)),
        wrapped: () => Wrapped.play(id),
        play: () => {
          const before = snapshot();
          state = switchGame(state, id);
          commit({ animate: true });
          Sheet.close();
          toast({ text: 'Now playing “' + (state.game.name || 'Untitled Game') + '”', icon: 'check', duration: 5000,
            action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit({ animate: true }); } } });
        },
        rename: () => renameFlow(id),
        finish: () => finishFlow(),
        resume: () => { state = resumeGame(state, id); commit(); toast({ text: 'Trip resumed', icon: 'check' }); },
        delete: async () => {
          const g = gameById(state, id);
          const r = await showAlert({
            title: 'Delete “' + (g.name || 'Untitled Game') + '”?',
            message: foundCount(g) + ' found plates and their locations will be deleted.',
            buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Delete', style: 'destructive', value: true }],
          });
          if (!r.value) return;
          const before = snapshot();
          state = deleteGame(state, id, Date.now());
          commit({ animate: true });
          Sheet.pop();
          toast({ text: 'Game deleted', duration: 6000, action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit({ animate: true }); } } });
        },
      },
    };
  }

  async function newGameFlow() {
    const r = await showAlert({
      title: 'New Game',
      message: foundCount(state.game) ? 'Your current game (' + foundCount(state.game) + ' found) is kept in Trips.' : 'Give your trip a name, or leave it blank.',
      input: { value: '', placeholder: 'e.g. Florida Road Trip 2026', maxLength: 60, autocapitalize: 'words' },
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Start', style: 'preferred', value: true }],
    });
    if (!r.value) return;
    const before = snapshot();
    state = newGame(state, r.text, Date.now());
    commit({ animate: true });
    Sheet.close();
    root.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    toast({ text: 'New game started. Your last trip is in Trips.', icon: 'check', duration: 5000,
      action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit({ animate: true }); } } });
  }

  async function renameFlow(id) {
    const g = gameById(state, id);
    const r = await showAlert({
      title: 'Game Name',
      message: 'Shown at the top of the screen and included when you share progress.',
      input: { value: g.name, placeholder: 'e.g. Florida Road Trip 2026', maxLength: 60, autocapitalize: 'words' },
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Save', style: 'preferred', value: true }],
    });
    if (!r.value) return;
    state = renameGame(state, id, r.text);
    commit();
  }

  async function finishFlow() {
    const n = foundCount(state.game);
    const r = await showAlert({
      title: 'Finish this trip?',
      message: n + ' of ' + TOTAL + ' found. Everyone on the trip gets to watch the Trip Wrapped. You can still resume it later; spotting another plate also picks it back up.',
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Finish Trip', style: 'preferred', value: true }],
    });
    if (!r.value) return;
    state = finishGame(state, state.game.id, Date.now());
    commit();
    TripAlerts.sendEnd(state.game);
    if (!Wrapped.isOpen() && !Wrapped.play(state.game.id)) { if (Sheet.isOpen()) Sheet.push(recapPage(state.game.id)); else Sheet.open(recapPage(state.game.id)); }
  }

  /* ---------- Trips tab ---------- */

  const PAST_COLORS = [['#ff8a3d', '#f2455a'], ['#1fb36f', '#2f80ed'], ['#8b5cf6', '#ff5fa2'], ['#14b8c4', '#6c5ce7'], ['#ffbf1f', '#ff8a3d']];
  function shortDuration(ms) {
    if (!ms) return '—';
    const min = Math.round(ms / 60000);
    if (min < 60) return min + ' min';
    if (min < 10 * 60) return Math.floor(min / 60) + ' h ' + (min % 60) + ' m';
    if (min < 48 * 60) return Math.round(min / 60) + ' hr';
    return Math.round(min / 1440) + ' days';
  }
  const act = (action, icon, color, label) =>
    '<button type="button" class="act" data-action="' + action + '"><span class="act-ic" style="background:' + color + '">' + ICON[icon] + '</span>' + esc(label) + '</button>';

  const tripsTab = {
    title: 'Trips',
    render() {
      const now = Date.now();
      const g = state.game;
      const r = computeRecap(g, now);
      const s = gameSummary(g, now);
      const meta = [s.dates, s.found + ' of ' + TOTAL + ' plates'];
      if (r.distanceKm > 0.5) meta.push(dist(r.distanceKm));
      const others = allGames(state).slice(1);
      const past = others.map((o, i) => {
        const os = gameSummary(o, now);
        const [c1, c2] = PAST_COLORS[i % PAST_COLORS.length];
        return '<button type="button" class="past-card" data-action="game" data-id="' + o.id + '">' +
          '<span class="past-th" style="background:' + c1 + '">' + os.found + '</span>' +
          '<span class="past-main"><b>' + esc(o.name || 'Untitled Trip') + '</b><small>' + esc(os.dates) + ' · ' + os.found + ' of ' + TOTAL + (os.status ? ' · ' + os.status : '') + '</small></span>' +
          '<span class="cell-chevron">' + ICON.chevronRight + '</span></button>';
      }).join('');
      return '<h1 class="page-title">Trips</h1>' +
        '<div class="trip-card">' +
          '<div class="trip-art">' + miniMapHTML(g, r, {}) +
            '<span class="trip-live' + (g.endedAt ? ' done' : '') + '"><i></i>' + (g.endedAt ? 'Finished' : 'Current trip') + '</span></div>' +
          '<div class="trip-body">' +
            '<button type="button" class="trip-name" data-action="name" aria-label="Rename trip">' + esc(g.name || 'Name this trip') + '<span class="trip-edit">' + ICON.pencil + '</span></button>' +
            '<p class="trip-meta">' + esc(meta.join(' · ')) + '</p>' +
            '<div class="bar"><i style="width:' + r.percent + '%"></i></div>' +
            '<div class="trip-acts">' +
              act('recap', 'trophy', 'var(--yellow)', 'Recap') +
              act('timeline', 'car', 'var(--blue)', 'Timeline') +
              act('shareGame', 'qr', 'var(--pink)', 'Share') +
            '</div>' +
          '</div>' +
        '</div>' +
        group(
          cell({ action: 'tripFrom', icon: 'home', color: 'var(--indigo)', label: 'Trip Start', value: g.from ? g.from.name || 'Set' : 'Add', chevron: true }) +
          cell({ action: 'tripTo', icon: 'flag', color: 'var(--red)', label: 'Destination', value: g.to ? g.to.name || 'Set' : 'Add', chevron: true }),
          'Route', 'Your drive from the start to your first plate, and to the destination once you finish, count toward the trip.') +
        group(
          (g.sync
            ? cell({ action: 'live', icon: 'live', color: 'var(--green)', label: 'Live Trip', value: Live.shortStatus(), chevron: true, cls: 'live-cell live-' + Live.info().status })
            : cell({ action: 'goLive', icon: 'live', color: 'var(--gray)', label: 'Make This Trip Live', value: 'Off', chevron: true })) +
          (g.endedAt
            ? cell({ action: 'resume', icon: 'restore', color: 'var(--indigo)', label: 'Resume Trip' })
            : cell({ action: 'finish', icon: 'flag', color: 'var(--indigo)', label: 'Finish Trip' })),
          null) +
        '<h3 class="group-header">Past Trips</h3>' +
        (past || '<p class="tab-note">Trips you finish or set aside will show up here.</p>') +
        '<button type="button" class="new-trip" data-action="newGame">' + ICON.plus + 'Start a New Trip</button>';
    },
    actions: {
      openMap: () => Tabs.show('map'),
      recap: () => Sheet.push(recapPage(state.game.id)),
      live: () => Sheet.push(livePage),
      goLive: () => Sheet.push(livePage),
      timeline: () => Sheet.push(timelinePage(state.game.id)),
      shareGame: () => Sheet.push(sharePage),
      name: () => renameFlow(state.game.id),
      finish: () => {
        if (!foundCount(state.game)) { toast({ text: 'Find a plate first!' }); return; }
        finishFlow();
      },
      resume: () => { state = resumeGame(state, state.game.id); commit(); toast({ text: 'Trip resumed', icon: 'check' }); },
      tripFrom: () => PinPicker.openEnd(state.game.id, 'from'),
      tripTo: () => PinPicker.openEnd(state.game.id, 'to'),
      newGame: newGameFlow,
      game: (el) => Sheet.push(gamePage(el.dataset.id)),
    },
  };

  /* ---------- Tabs: Plates, Map, Trips, More ---------- */

  /* ---------- Live trips: real-time sync between phones ----------
   * Phones can't reach each other directly, so changes travel through the game's own sync
   * server (a free Cloudflare Worker, see the plate-game-sync repository). Its address is in
   * sync-config.json on the website. Every message is encrypted on the phone with a key that
   * only exists in the share link (and QR code), so the server only sees scrambled data. It
   * keeps messages for two weeks, so a phone that was closed catches up when it opens.
   * iPhone web apps can't run in the background, so a phone syncs while the app is open. */
  const Live = (function () {
    const SERVER_KEY = 'plateSpotter.server';
    // plateSpotter.relay pins a server (used by the tests); otherwise sync-config.json names it.
    const PINNED = (() => { try { return localStorage.getItem('plateSpotter.relay') || ''; } catch (e) { return ''; } })();
    let SERVER = PINNED || (() => { try { return localStorage.getItem(SERVER_KEY) || ''; } catch (e) { return ''; } })();
    let serverAt = 0;
    /** Reads the sync server's address from the website (at most every few minutes). */
    async function loadServer(force) {
      if (PINNED || navigator.onLine === false || (!force && Date.now() - serverAt < 5 * 60000)) return;
      serverAt = Date.now();
      try {
        const r = await fetch('sync-config.json?t=' + Date.now(), { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (!j || typeof j.server !== 'string') return;
        const next = j.server.trim().replace(/\/+$/, '');
        if (next && !/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(next)) return;
        if (next === SERVER) return;
        SERVER = next;
        try { localStorage.setItem(SERVER_KEY, next); } catch (e) { /* ignore */ }
        if (topic) { connect(); if (pending) queue(300); } else setStatus(status);
        try { TripAlerts.soon(); } catch (e) { /* not ready */ }
      } catch (e) { /* offline: keep what we had */ }
    }
    const META_KEY = 'plateSpotter.live';
    let meta = {};
    try { meta = JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch (e) { meta = {}; }
    if (typeof meta.dev !== 'string' || meta.dev.length < 8) meta.dev = b64urlEncode(crypto.getRandomValues(new Uint8Array(9)));
    meta.last = meta.last || {}; meta.sent = meta.sent || {}; meta.peers = meta.peers || {}; meta.trSent = meta.trSent || {};
    let metaTimer = null;
    const saveMeta = () => { clearTimeout(metaTimer); metaTimer = setTimeout(() => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* ignore */ } }, 300); };
    saveMeta();

    let sock = null, topic = null, known = null, knownId = null;
    let status = 'off', retry = 0, retryTimer = null, pubTimer = null, sending = false, pending = false, lastRecv = 0;
    let limitedUntil = 0, failures = 0;
    function closeSock() { if (sock) { const s0 = sock; sock = null; try { s0.close(); } catch (e) { /* ignore */ } } }
    /** Remembers why the last send didn't go through, for the Live Trip page. */
    function sendFailed(code) { meta.err = { t: Date.now(), s: code }; saveMeta(); try { Sheet.refresh(); } catch (e) { /* ignore */ } }
    let news = [], newsTimer = null;
    const on = () => !!state.game.sync;

    function remember() { known = liveBodies(state.game); knownId = state.game.id; }
    const sortedJson = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, o[k]]));
    function setStatus(st) {
      if (st === status) return;
      status = st;
      try { renderHeader(foundCount(state.game)); Tabs.refresh(); Sheet.refresh(); } catch (e) { /* not ready */ }
    }
    /** Called before every save: stamps what this phone changed and queues a send. */
    function beforeSave() {
      if (!on()) { if (topic) stop(); return; }
      if (knownId !== state.game.id || !known) remember();
      else if (stampLiveChanges(state.game, known, Date.now())) { remember(); queue(2500); }
      if (state.game.sync.topic !== topic) start();
    }
    function start() {
      stop();
      topic = state.game.sync.topic;
      remember();
      connect();
    }
    function stop() {
      clearTimeout(retryTimer); clearTimeout(pubTimer);
      closeSock();
      topic = null; pending = false;
      setStatus('off');
    }
    function connect() {
      clearTimeout(retryTimer);
      closeSock();
      if (!on() || !topic || document.visibilityState === 'hidden') return;
      if (!SERVER) { setStatus('setup'); return; }
      if (navigator.onLine === false) { setStatus('offline'); return; }
      setStatus('connecting');
      let ws;
      try { ws = new WebSocket(SERVER.replace(/^http/, 'ws') + '/t/' + topic + '/ws'); } catch (e) { setStatus('offline'); return; }
      sock = ws;
      ws.onopen = () => {
        if (sock !== ws) return;
        retry = 0;
        const since = Number(meta.last[topic]);
        ws.send(JSON.stringify({ since: Number.isFinite(since) && since > 0 ? since : 0 }));
        setStatus(Date.now() < limitedUntil ? 'limited' : 'live');
        // Say hello with the whole trip now and then, so a phone that opens later can catch up.
        if (pending || Date.now() - (meta.sent[topic] || 0) > 20 * 60000) queue(700);
      };
      ws.onmessage = (e) => { if (sock === ws && e.data !== 'pong') onRelay(e.data); };
      ws.onerror = () => { /* onclose follows */ };
      ws.onclose = () => {
        if (sock !== ws) return;
        sock = null;
        setStatus(navigator.onLine === false ? 'offline' : 'connecting');
        retry++;
        retryTimer = setTimeout(connect, Math.min(60000, 1500 * 2 ** Math.min(retry, 6)));
      };
    }
    // Keeps the connection from being dropped as idle (the server answers without waking up).
    setInterval(() => { if (sock && sock.readyState === 1) { try { sock.send('ping'); } catch (e) { /* ignore */ } } }, 25000);
    async function onRelay(data) {
      let j;
      try { j = JSON.parse(data); } catch (e) { return; }
      if (!j || typeof j.b !== 'string') return;
      const t = topic;
      if (!t || !state.game.sync) return;
      if (Number.isFinite(j.id) && j.id > (Number(meta.last[t]) || 0)) { meta.last[t] = j.id; saveMeta(); }
      const msg = await LiveCrypto.open(state.game.sync.key, j.b);
      if (!msg || msg.d === meta.dev || !state.game.sync || state.game.sync.topic !== t) return;
      lastRecv = Date.now();
      if (msg.k === 'tr') { takeTrack(msg); return; }
      const peers = meta.peers[t] || (meta.peers[t] = {});
      peers[String(msg.d).slice(0, 20)] = { w: typeof msg.w === 'string' ? msg.w.slice(0, 30) : '', t: lastRecv };
      saveMeta();
      const before = state.game;
      const r = mergeLive(before, msg);
      const differs = JSON.stringify(liveBodies(r.game)) !== JSON.stringify(liveBodies(before)) || r.game.startedAt !== before.startedAt ||
        sortedJson(r.game.mt) !== sortedJson(before.mt) || r.game.nmt !== before.nmt || r.game.emt !== before.emt;
      if (differs) {
        const prevCount = foundCount(before);
        state.game = r.game;
        r.changes.forEach((c) => {
          if (!c.found || c.was || state.game.info[c.abbr]) return;
          state.game.info[c.abbr] = { how: 'live', fromName: typeof msg.w === 'string' ? msg.w.slice(0, 30) : '', fromDev: String(msg.d).slice(0, 20), gotAt: lastRecv, v: APP_VERSION };
        });
        remember();
        commit({ animate: true });
        if (r.changes.length) announce(r.changes, msg.w);
        try { celebrateProgress(prevCount, foundCount(state.game)); } catch (e) { /* ignore */ }
      } else {
        try { Tabs.refresh(); Sheet.refresh(); } catch (e) { /* ignore */ }
      }
      if (r.behind) queue(600 + Math.random() * 1400);
      if (Array.isArray(msg.k2)) { const hours = trackHoursToSend(state.game.track, msg.k2); if (hours.length) scheduleTrack(hours); }
    }

    /* The GPS route: chunks of points, sent as the route grows and when another phone is missing some. */
    const gotTimes = new Set();
    let trTimer = null;
    const trHours = new Set();
    function takeTrack(msg) {
      const pts = decodeTrackChunk(msg.c);
      pts.forEach((p) => gotTimes.add(p[0]));
      const added = mergeTrackPoints(state.game, pts);
      if (!added) return;
      saveQuiet();
      try { MapView.refreshRoute(); MapView.refresh(); GapFill.soon(8000); Tabs.refresh(); } catch (e) { /* not ready */ }
    }
    function scheduleTrack(hours, delay) {
      hours.forEach((h) => trHours.add(h));
      clearTimeout(trTimer);
      trTimer = setTimeout(sendTrack, delay == null ? 1500 + Math.random() * 2500 : delay);
    }
    async function sendTrack() {
      trTimer = null;
      if (!on() || !topic || !SERVER || navigator.onLine === false || status === 'limited') return;
      const t = topic, key = state.game.sync.key, now = Date.now();
      meta.trLog = (meta.trLog || []).filter((x) => now - x < 30 * 60000);
      const wm = meta.trSent[t] || 0;
      const pts = state.game.track.filter((p) => trHours.has(hourOf(p[0])) || (p[0] > wm && !gotTimes.has(p[0])));
      trHours.clear();
      for (let i = 0; i < pts.length; i += TRACK_CHUNK) {
        const chunk = pts.slice(i, i + TRACK_CHUNK);
        // At most 40 route messages every half hour, to stay well inside the server's free daily limit.
        if (meta.trLog.length >= 40) { chunk.concat(pts.slice(i + TRACK_CHUNK)).forEach((p) => trHours.add(hourOf(p[0]))); scheduleTrack([], 10 * 60000); break; }
        try {
          const body = await LiveCrypto.seal(key, { v: 1, k: 'tr', d: meta.dev, t: now, c: encodeTrackChunk(chunk) });
          const res = await fetch(SERVER + '/t/' + t, { method: 'POST', body, keepalive: true });
          if (res.status === 429) { limited(); break; }
          if (!res.ok) throw new Error('relay ' + res.status);
          meta.trLog.push(Date.now());
          meta.trSent[t] = Math.max(meta.trSent[t] || 0, chunk[chunk.length - 1][0]);
          saveMeta();
        } catch (e) { scheduleTrack(chunk.map((p) => hourOf(p[0])), 60000); break; }
      }
    }
    // While open: send new route points every so often, and say hello now and then so phones compare routes.
    setInterval(() => {
      if (!on() || !topic || status !== 'live') return;
      const wm = meta.trSent[topic] || 0;
      const fresh = state.game.track.filter((p) => p[0] > wm && !gotTimes.has(p[0]));
      if (fresh.length >= 30 || (fresh.length && Date.now() - fresh[0][0] > 15 * 60000)) scheduleTrack([], 0);
      if (Date.now() - (meta.sent[topic] || 0) > 30 * 60000 && !pending) queue(1000);
    }, 60000);
    function limited() {
      if (status !== 'limited') toast({ text: 'Live sync is paused for a few minutes: the sync server is busy. It picks up again by itself.', duration: 7000 });
      limitedUntil = Date.now() + 5 * 60000;
      sendFailed(429);
      setStatus('limited');
      queue(5 * 60000);
    }
    /** Starts over: reads the relay's last 12 hours again and sends this phone's whole trip and route digest. */
    function syncNow() {
      if (!on() || !topic) return;
      delete meta.last[topic]; saveMeta();
      limitedUntil = 0; failures = 0;
      if (status === 'limited') setStatus('connecting');
      loadServer(true).finally(() => { connect(); queue(0); });
    }
    // Several messages can arrive at once (catching up); tell the player once.
    function announce(changes, who) {
      news = news.concat(changes.map((c) => Object.assign({ who }, c)));
      clearTimeout(newsTimer);
      newsTimer = setTimeout(() => {
        const finds = news.filter((c) => c.found && !c.was), back = news.filter((c) => !c.found);
        news = [];
        if (finds.length === 1 && !back.length) {
          const c = finds[0], name = c.by || c.who;
          toast({ text: (name ? name + ' found ' : 'Found on another phone: ') + PLATE_BY_ABBR[c.abbr].name + '!', badge: c.abbr, duration: 4000 });
        } else if (finds.length || back.length) {
          const parts = [];
          if (finds.length) parts.push(finds.length + ' new plate' + (finds.length === 1 ? '' : 's'));
          if (back.length) parts.push(back.length === 1 ? PLATE_BY_ABBR[back[0].abbr].name + ' moved back' : back.length + ' moved back');
          toast({ text: parts.join(', ') + ' from ' + (finds[0] && finds[0].who || (back[0] && back[0].who) || 'another phone'), icon: 'check', duration: 4000 });
        }
      }, 900);
    }
    function queue(delay) {
      pending = true;
      clearTimeout(pubTimer);
      pubTimer = setTimeout(send, delay == null ? 500 : delay);
    }
    async function send() {
      if (!on() || !topic) return;
      if (sending) { queue(800); return; }
      if (!SERVER) { setStatus('setup'); return; }
      if (navigator.onLine === false) { setStatus('offline'); return; }
      sending = true;
      const t = topic, key = state.game.sync.key;
      try {
        let msg = buildLiveMsg(state.game, meta.dev, state.settings.liveName || '', Date.now());
        let dg = null;
        try { dg = trackDigest(state.game.track); } catch (e) { dg = null; }
        if (dg) msg.k2 = dg;
        let body = await LiveCrypto.seal(key, msg);
        if (body.length > 3900 && msg.k2) { msg.k2 = [msg.k2[0] + Math.max(0, (msg.k2.length - 1) / 2 - 48)].concat(msg.k2.slice(-96)); body = await LiveCrypto.seal(key, msg); }
        if (body.length > 3900 && msg.k2) { delete msg.k2; body = await LiveCrypto.seal(key, msg); }
        // The relay takes up to 4 KB per message; drop notes, then locations, if a trip ever gets that big.
        if (body.length > 3900) { for (const a in msg.p) msg.p[a] = msg.p[a].slice(0, 5); body = await LiveCrypto.seal(key, msg); }
        if (body.length > 3900) { for (const a in msg.p) msg.p[a] = msg.p[a].slice(0, 2); body = await LiveCrypto.seal(key, msg); }
        let res;
        try { res = await fetch(SERVER + '/t/' + t, { method: 'POST', body, keepalive: true }); } catch (e) { res = { status: 0, ok: false }; }
        if (res.status === 429) { limited(); return; }
        if (!res.ok) {
          sendFailed(res.status);
          failures++;
          queue(Math.min(5 * 60000, 15000 * 2 ** Math.min(failures - 1, 5)));
          return;
        }
        failures = 0;
        if (meta.err) { delete meta.err; saveMeta(); }
        if (topic === t) { pending = false; meta.sent[t] = Date.now(); saveMeta(); if (status === 'limited') { limitedUntil = 0; setStatus(sock ? 'live' : 'connecting'); } }
        try { Tabs.refresh(); Sheet.refresh(); } catch (e) { /* ignore */ }
      } catch (e) {
        failures++;
        queue(Math.min(5 * 60000, 15000 * 2 ** Math.min(failures - 1, 5)));
      } finally {
        sending = false;
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (!topic) return;
      if (document.visibilityState === 'visible') { loadServer(); connect(); if (pending) queue(300); }
      else { closeSock(); clearTimeout(retryTimer); if (pending) { clearTimeout(pubTimer); send(); } }
    });
    root.addEventListener('online', () => { if (topic) { connect(); if (pending) queue(300); } });
    root.addEventListener('offline', () => { if (!topic) return; closeSock(); clearTimeout(retryTimer); setStatus('offline'); });

    function info() {
      const peers = topic && meta.peers[topic] ? Object.values(meta.peers[topic]).filter((p) => Date.now() - p.t < 6 * 3600e3) : [];
      const err = meta.err && Date.now() - meta.err.t < 30 * 60000 ? meta.err.s : null;
      return { on: on(), status, pending, lastRecv, lastSent: topic ? meta.sent[topic] || 0 : 0, peers, err, server: !!SERVER };
    }
    function shortStatus() {
      const i = info();
      if (!i.on) return 'Off';
      if (i.status === 'live') return i.pending ? 'Sending…' : 'On';
      if (i.status === 'connecting') return 'Connecting…';
      if (i.status === 'limited') return 'Paused';
      if (i.status === 'setup') return 'Not set up';
      return 'Waiting for signal';
    }
    return {
      beforeSave, info, shortStatus, connect,
      /** Takes the current trip as already known (after a change that came from another phone). */
      adopt() { if (topic) remember(); },
      boot() { loadServer(true); if (on()) start(); },
      /** Makes the current trip live (a new private channel) if it isn't yet. */
      ensureOn() { if (!state.game.sync) { state.game.sync = { topic: LiveCrypto.newTopic(), key: LiveCrypto.newKey() }; commit(); } },
      leave() { state.game.sync = null; commit(); },
      sendNow() { queue(0); },
      syncNow,
      device: () => meta.dev,
      server: () => SERVER,
    };
  })();


  /* ---------- Trip-end alerts ----------
   * When someone finishes a live trip, the other phones get one notification, even with the app
   * closed. It uses web push through the game's own sync server (same as live trips): each phone signs
   * up for a private "-end" channel of its trip, and the phone that finishes posts one encrypted
   * message there. The service worker unlocks it with the trip key, shows the notification and
   * keeps the news, so the app can finish the trip and play Trip Wrapped the next time it opens. */
  const TripAlerts = (function () {
    const SERVER = () => Live.server();
    const BOX = 'plate-push-v1', KEYS_URL = './__push/keys', INBOX_URL = './__push/inbox';
    const META_KEY = 'plateSpotter.alerts';
    let meta = {};
    try { meta = JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch (e) { meta = {}; }
    meta.asked = meta.asked || {}; meta.pend = meta.pend || {};
    const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* ignore */ } };
    const endTopic = (t) => t + '-end';
    const supported = () => 'serviceWorker' in navigator && 'PushManager' in root && 'Notification' in root && !!navigator.serviceWorker.controller;
    const permission = () => (root.Notification ? Notification.permission : 'denied');

    const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('no worker')), 8000))]);
    async function putJSON(url, obj) {
      const c = await caches.open(BOX);
      await c.put(url, new Response(JSON.stringify(obj), { headers: { 'Content-Type': 'application/json' } }));
    }
    async function getJSON(url) {
      try {
        if (!(await caches.has(BOX))) return null; // don't create the box just by looking
        const c = await caches.open(BOX); const r = await c.match(url); return r ? await r.json() : null;
      } catch (e) { return null; }
    }
    /** The service worker reads trip keys from here to unlock a notification. */
    async function writeKeys() {
      const trips = {};
      allGames(state).forEach((g) => { if (g && g.sync && g.sync.topic) trips[endTopic(g.sync.topic)] = { k: g.sync.key, n: g.name || '' }; });
      await putJSON(KEYS_URL, { dev: Live.device(), total: TOTAL, trips });
    }
    /** The sync server's notification key (kept, so sign-ups work with a weak signal too). */
    async function vapidKey() {
      try {
        const r = await fetch(SERVER() + '/vapid', { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (j && typeof j.key === 'string' && j.key.length > 40) { meta.vapid = j.key; meta.vapidFor = SERVER(); saveMeta(); return j.key; }
      } catch (e) { /* use the kept one */ }
      if (meta.vapid && meta.vapidFor === SERVER()) return meta.vapid;
      throw new Error('no server key');
    }
    const sameKey = (sub, key) => {
      try {
        const a = new Uint8Array(sub.options.applicationServerKey);
        return a.length === key.length && a.every((x, i) => x === key[i]);
      } catch (e) { return true; } // can't tell: keep it
    };

    let syncing = false, again = false;
    /** Signs this phone up for the current live trip's end (or signs it off once there's nothing to wait for). */
    async function sync() {
      if (!supported() || permission() !== 'granted' || !SERVER()) return;
      if (syncing) { again = true; return; }
      syncing = true;
      try {
        await writeKeys();
        const g = state.game;
        const want = g.sync && !g.endedAt ? [endTopic(g.sync.topic)] : [];
        const reg = await ready();
        let sub = await reg.pushManager.getSubscription();
        const same = JSON.stringify(want) === JSON.stringify(meta.topics || []);
        if (!want.length) {
          const j = sub ? sub.toJSON() : meta.endpoint && meta.auth ? { endpoint: meta.endpoint, keys: { auth: meta.auth } } : null;
          if (j && (meta.topics || []).length) {
            const res = await fetch(SERVER() + '/push', { method: 'DELETE', body: JSON.stringify({ endpoint: j.endpoint, topics: meta.topics }) });
            if (res.ok || res.status === 400) { meta.topics = []; meta.at = Date.now(); saveMeta(); }
          }
          return;
        }
        // Re-send every few days: the server forgets sign-ups that haven't been renewed in three months.
        if (sub && same && meta.endpoint === sub.endpoint && meta.server === SERVER() && Date.now() - (meta.at || 0) < 3 * 864e5) return;
        const key = b64urlDecode(await vapidKey());
        // A sign-up made for another server's key (the old relay) can't receive this server's notifications.
        if (sub && !sameKey(sub, key)) { try { await sub.unsubscribe(); } catch (e) { /* ignore */ } sub = null; }
        if (!sub) {
          try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); } catch (e) {
            const old = await reg.pushManager.getSubscription();
            if (old) { await old.unsubscribe(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); } else throw e;
          }
        }
        const j = sub.toJSON();
        const res = await fetch(SERVER() + '/push', { method: 'POST', body: JSON.stringify({ endpoint: j.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, topics: want }) });
        if (!res.ok) throw new Error('server ' + res.status);
        meta.topics = want; meta.endpoint = j.endpoint; meta.auth = j.keys.auth; meta.server = SERVER(); meta.at = Date.now(); meta.err = ''; saveMeta();
      } catch (e) {
        meta.err = String((e && e.message) || e).slice(0, 80); saveMeta();
      } finally {
        syncing = false;
        if (again) { again = false; setTimeout(sync, 500); }
      }
    }

    /** The phone that finishes the trip tells the others' phones. */
    async function sendEnd(game) {
      if (!game || !game.sync || !game.endedAt) return;
      const msg = { v: 1, k: 'end', d: Live.device(), w: myName(), n: game.name || '', e: game.endedAt, em: game.emt || game.endedAt, c: foundCount(game), t: TOTAL };
      meta.pend[game.sync.topic] = { msg, key: game.sync.key, at: Date.now() };
      saveMeta();
      // Sign this phone off first, so it doesn't notify itself.
      await sync();
      await flush();
    }
    async function flush() {
      for (const [topic, p] of Object.entries(meta.pend)) {
        if (Date.now() - p.at > 12 * 3600e3) { delete meta.pend[topic]; continue; }
        if (navigator.onLine === false || !SERVER()) return;
        // If the trip was resumed before this got out, don't send it.
        const g = allGames(state).find((x) => x && x.sync && x.sync.topic === topic);
        if (!g || !g.endedAt) { delete meta.pend[topic]; continue; }
        try {
          const body = await LiveCrypto.seal(p.key, p.msg);
          const res = await fetch(SERVER() + '/t/' + endTopic(topic), { method: 'POST', body, keepalive: true });
          if (res.ok) delete meta.pend[topic];
        } catch (e) { /* try again when there's signal */ }
      }
      saveMeta();
    }

    /** News the service worker kept from notifications: finish those trips here too. */
    async function checkInbox() {
      if (!('caches' in root)) return;
      const box = await getJSON(INBOX_URL);
      if (!box || !Array.isArray(box.items) || !box.items.length) return;
      try { await (await caches.open(BOX)).delete(INBOX_URL); } catch (e) { /* ignore */ }
      let changed = false;
      box.items.forEach((it) => {
        if (!it || typeof it.topic !== 'string' || !isTs(it.e)) return;
        const em = isTs(it.em) ? it.em : it.e;
        const g = allGames(state).find((x) => x && x.sync && x.sync.topic === it.topic);
        if (!g || (g.emt || 0) >= em) return;
        g.endedAt = it.e; g.emt = em;
        changed = true;
      });
      try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {}); } catch (e) { /* ignore */ }
      if (changed) { Live.adopt(); commit(); }
    }

    /** Asks once per live trip, with a tap, whether to turn alerts on. */
    async function maybeAsk() {
      const g = state.game;
      if (!g.sync || g.endedAt || !supported() || permission() !== 'default') return;
      if (meta.asked[g.sync.topic] || Wrapped.isOpen() || !$('alertLayer').hidden || document.visibilityState === 'hidden') return;
      meta.asked[g.sync.topic] = Date.now(); saveMeta();
      await showAlert({
        title: 'Know when the trip ends?',
        message: 'When anyone finishes this trip, you’ll get one notification, even if the app is closed. Your Trip Wrapped will be waiting.',
        buttons: [{ label: 'Not Now', style: 'cancel', value: false }, { label: 'Turn On', style: 'preferred', value: true, tap: () => request() }],
      });
    }
    let asking = null;
    /** Must start inside a tap: iPhone only shows the permission prompt then. */
    function request() {
      if (!root.Notification || !Notification.requestPermission) return Promise.resolve('denied');
      if (!asking) {
        asking = Promise.resolve(Notification.requestPermission()).then((p) => {
          asking = null;
          if (p === 'granted') { sync(); toast({ text: 'You’ll get a heads-up when the trip ends.', icon: 'check' }); }
          try { Sheet.refresh(); } catch (e) { /* ignore */ }
          return p;
        }, () => { asking = null; return 'denied'; });
      }
      return asking;
    }
    function status() {
      if (!supported()) return 'unsupported';
      const p = permission();
      if (p === 'denied') return 'denied';
      if (p !== 'granted') return 'off';
      if (!SERVER()) return 'setup';
      return meta.err && !(meta.topics || []).length ? 'error' : 'on';
    }

    let soonTimer = null;
    function soon() { clearTimeout(soonTimer); soonTimer = setTimeout(() => { sync(); flush(); maybeAsk(); }, 2500); }
    function boot() {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'TRIP_INBOX') checkInbox(); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkInbox(); soon(); } });
      root.addEventListener('online', () => flush());
      navigator.serviceWorker.ready.then(() => { checkInbox(); soon(); }).catch(() => {});
    }
    return { boot, sync, soon, sendEnd, flush, checkInbox, request, status, maybeAsk, endTopic };
  })();

  function alertsGroup() {
    const st = TripAlerts.status();
    const value = { on: 'On', off: 'Off', denied: 'Off in Settings', unsupported: 'Home Screen only', error: 'Not connected', setup: 'Not set up' }[st];
    return '<div class="alerts-group">' + group(cell({ action: 'alerts', icon: 'flag', color: 'var(--pink)', label: 'Trip-End Alerts', value: st === 'off' ? 'Turn On' : value }), null,
      'When anyone finishes the trip, every phone gets a notification, even with the app closed, and plays the Trip Wrapped.') + '</div>';
  }

  const livePage = {
    title: 'Live Trip',
    render() {
      const g = state.game, i = Live.info();
      if (!g.sync) {
        return '<div class="page-pad">' +
          '<div class="live-hero">' + pal('wow') + '<h2>Play together, live</h2><p>Make this trip live, then share it. Plates found on any phone show up on everyone’s phone within a few seconds.</p></div>' +
          '<div class="btn-stack"><button type="button" class="btn primary" data-action="enable">' + ICON.live + 'Make Live and Share</button></div>' +
          '<p class="group-footer">Changes are encrypted on your phone before they’re sent, using a key that’s only in your share link. They travel through the game’s own sync server, which can’t read them.</p>' +
          '</div>';
      }
      const label = { live: 'Connected', connecting: 'Connecting…', offline: 'Waiting for signal', limited: 'Paused: the sync server is busy. Trying again soon.', setup: 'Sync server not set up yet', off: 'Off' }[i.status] || '';
      const why = { 0: 'no connection', 403: 'refused by the server', 404: 'server not found', 413: 'too big', 429: 'server busy' };
      const errText = i.err != null ? (why[i.err] || (i.err >= 500 ? 'server error' : 'error ' + i.err)) : '';
      const when = (t) => (t ? ago(t, Date.now()) : 'not yet');
      const names = i.peers.map((p) => p.w).filter(Boolean);
      const others = i.peers.length;
      return '<div class="page-pad">' +
        '<div class="live-hero live-' + i.status + '">' + pal(i.status === 'live' ? 'happy' : 'sleepy') +
          '<h2>' + (i.status === 'live' ? 'This trip is live' : 'Live trip') + '</h2>' +
          '<p><span class="live-pill"><i></i>' + esc(label) + '</span></p></div>' +
        group(
          '<div class="cell static"><span class="cell-label">Other phones</span><span class="cell-value">' + (others ? others + (names.length ? ' · ' + esc(names.join(', ')) : '') : 'None yet') + '</span></div>' +
          '<div class="cell static"><span class="cell-label">Last update received</span><span class="cell-value">' + esc(when(i.lastRecv)) + '</span></div>' +
          '<div class="cell static"><span class="cell-label">Last sent</span><span class="cell-value">' + esc(i.pending ? (errText ? 'Not sent yet: ' + errText : i.status === 'setup' ? 'Waiting for the sync server' : 'Sending…') : when(i.lastSent)) + '</span></div>') +
        '<h3 class="group-header">Your Name</h3>' +
        '<div class="cell-group pad"><input class="field" id="liveName" type="text" maxlength="30" placeholder="So others see “Ellie found Texas!”" autocapitalize="words" autocomplete="off" autocorrect="off" enterkeyhint="done" value="' + esc(state.settings.liveName || '') + '"></div>' +
        '<div class="btn-stack"><button type="button" class="btn primary" data-action="invite">' + ICON.qr + 'Invite Someone to This Trip</button>' +
          '<button type="button" class="btn secondary" data-action="syncNow">' + ICON.restore + 'Sync Now</button></div>' +
        alertsGroup() +
        '<p class="group-footer">Plates, pins and the GPS route are shared, so every phone shows the same map. Phones sync while the app is open. A phone that was closed catches up within a few seconds of opening it, as long as it was closed for less than about 12 hours (or another phone in the trip is open).</p>' +
        group(cell({ action: 'leave', label: 'Stop Live Sync on This Phone', cls: 'destructive centered' }), null, 'This phone keeps its plates but stops sending and receiving. Other phones aren’t affected.') +
        '</div>';
    },
    mounted(el) {
      const input = el.querySelector('#liveName');
      if (!input) return;
      input.addEventListener('input', () => { state.settings.liveName = input.value.trim().slice(0, 30); saveQuiet(); });
      input.addEventListener('change', () => Live.sendNow());
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    },
    actions: {
      enable: () => { Live.ensureOn(); Sheet.push(sharePage); },
      alerts: () => {
        const st = TripAlerts.status();
        if (st === 'off') { TripAlerts.request(); return; }
        if (st === 'error') { TripAlerts.sync().then(() => Sheet.refresh()); toast({ text: 'Trying again…' }); return; }
        showAlert({ title: 'Trip-end alerts', message: {
          on: 'They’re on. When anyone finishes this trip, this phone gets one notification, and the Trip Wrapped is ready when you open the app.',
          denied: 'Notifications for Plate Game are turned off. To turn them on: iPhone Settings › Notifications › Plate Game › Allow Notifications.',
          unsupported: 'Alerts work in the Home Screen app. In Safari, tap Share › Add to Home Screen, then open Plate Game from your Home Screen.',
        }[st] || '', buttons: [{ label: 'OK', style: 'cancel' }] });
      },
      invite: () => Sheet.push(sharePage),
      syncNow: () => {
        if (navigator.onLine === false) { toast({ text: 'No signal right now. It will sync when there is.' }); return; }
        Live.syncNow();
        toast({ text: 'Syncing with the other phones…', icon: 'check' });
      },
      leave: async () => {
        const r = await showAlert({
          title: 'Stop live sync?', message: 'This phone keeps its plates but stops getting updates from the others. To rejoin, scan the trip’s code again.',
          buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Stop Live Sync', style: 'destructive', value: true }],
        });
        if (!r.value) return;
        Live.leave();
        Sheet.pop ? Sheet.pop() : Sheet.close();
        toast({ text: 'Live sync is off on this phone.', duration: 4000 });
      },
    },
  };

  const Tabs = (function () {
    const views = { plates: $('platesView'), trips: $('tripsView'), more: $('moreView') };
    const pages = { trips: tripsTab, more: moreTab };
    const bar = $('tabbar');
    const summary = $('mapSummary');
    let current = 'plates', back = 'plates';
    const scrolls = {};

    function mark(name) {
      docEl.dataset.tab = name;
      bar.querySelectorAll('.tab').forEach((b) => {
        const on = b.dataset.tab === name;
        b.classList.toggle('on', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
    }
    function renderView(name) {
      const pg = pages[name];
      if (pg) views[name].innerHTML = pg.render();
    }
    function show(name) {
      if (name === current) {
        if (name !== 'map') root.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
        return;
      }
      hidePanel();
      if (document.activeElement === input) input.blur();
      if (current !== 'map') scrolls[current] = root.scrollY;
      const prev = current;
      current = name;
      mark(name);
      if (name === 'map') {
        back = prev;
        if (pages[prev]) views[prev].innerHTML = '';
        docEl.classList.add('tab-map');
        measureDock();
        renderSummary(false);
        Promise.resolve(MapView.open()).then(() => renderSummary(true));
        return;
      }
      if (prev === 'map') { docEl.classList.remove('tab-map'); summary.hidden = true; docEl.style.setProperty('--sum-h', '0px'); MapView.close(); }
      Object.keys(views).forEach((k) => { views[k].hidden = k !== name; });
      if (pages[prev]) views[prev].innerHTML = '';
      renderView(name);
      if (name === 'plates') { render(); fitTitle(); }
      root.scrollTo(0, scrolls[name] || 0);
      measureDock();
      onScroll();
      if (!reduceMotion()) views[name].animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: EASE });
    }
    function refresh() {
      if (pages[current]) {
        const y = root.scrollY;
        renderView(current);
        root.scrollTo(0, y);
      }
      if (current === 'map') renderSummary(true);
    }
    /** The map was closed some other way (e.g. a fallback): leave the Map tab if it stays closed. */
    function mapClosed() {
      if (current !== 'map') return;
      setTimeout(() => {
        if (current === 'map' && !MapView.isOpen()) show(back === 'map' ? 'plates' : back);
      }, 450);
    }

    const stat = (v, l) => '<div class="ms-stat"><b>' + esc(v) + '</b><small>' + esc(l) + '</small></div>';
    function renderSummary(ready) {
      if (current !== 'map') { summary.hidden = true; return; }
      const g = state.game;
      const r = computeRecap(g, Date.now());
      const canPlay = ready && $('mapLayer').classList.contains('gl') && !$('glPlay').hidden;
      summary.innerHTML = '<div class="ms-stats">' +
          stat(r.distanceKm > 0.05 ? dist(r.distanceKm) : '0 ' + (units() === 'km' ? 'km' : 'mi'), 'Driven') +
          stat(String(r.regions.length), r.regions.length === 1 ? 'State' : 'States') +
          stat(shortDuration(analyzeTrip(g).drivingMs || r.durationMs), 'Driving') +
        '</div>' +
        '<div class="ms-acts">' +
          (canPlay ? '<button type="button" class="btn primary" data-ms="play">' + ICON.play + 'Play Trip</button>' : '') +
          '<button type="button" class="btn secondary" data-ms="timeline">' + ICON.car + 'Timeline</button>' +
        '</div>';
      summary.hidden = false;
      requestAnimationFrame(() => docEl.style.setProperty('--sum-h', (summary.hidden ? 0 : summary.offsetHeight + 10) + 'px'));
    }
    summary.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ms]');
      if (!b) return;
      if (b.dataset.ms === 'play') $('glPlay').click();
      if (b.dataset.ms === 'timeline') Sheet.open(timelinePage(state.game.id));
    });

    bar.addEventListener('click', (e) => {
      const b = e.target.closest('.tab');
      if (b) show(b.dataset.tab);
    });
    Object.keys(pages).forEach((k) => {
      views[k].addEventListener('click', (e) => {
        const t = e.target.closest('[data-action]');
        if (!t || current !== k) return;
        const fn = pages[k].actions[t.dataset.action];
        if (fn) fn(t, e);
      });
    });
    mark('plates');
    return { show, refresh, mapClosed, current: () => current, inMap: () => current === 'map' };
  })();

  // How much of the bottom of the screen the dock covers (toasts and the map sit above it).
  function measureDock() {
    const dock = $('dock');
    const top = dock.getBoundingClientRect().top;
    const h = Math.max(0, root.innerHeight - top);
    docEl.style.setProperty('--dock-h', Math.round(h) + 'px');
    if (!docEl.classList.contains('keyboard-open')) docEl.style.setProperty('--dock-space', Math.round(h) + 'px');
  }
  if (root.ResizeObserver) new ResizeObserver(() => measureDock()).observe($('dock'));

  /* ---------- In-app QR scanner ----------
   * Home Screen web apps can't receive links (iOS opens them in Safari), so the
   * passenger scans the code from inside the app instead. */

  const Scanner = (function () {
    const layer = $('scanner');
    const video = $('scanVideo');
    const hint = $('scanHint');
    const HINT = 'On the other phone, open More › Share This Game, then fit the code inside the square.';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let stream = null, timer = null, running = false, detector = null, lastBad = 0, session = 0;

    async function open() {
      hidePanel();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      Sheet.close();
      const my = ++session;
      hint.textContent = HINT;
      layer.hidden = false;
      layer.classList.remove('live');
      docEl.classList.add('modal-open');
      requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('open')));
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { fail('unsupported'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false,
        });
      } catch (e) {
        if (my === session) fail(e && e.name);
        return;
      }
      if (my !== session || layer.hidden) { stopStream(); return; }
      video.srcObject = stream;
      try { await video.play(); } catch (e) { /* autoplay is allowed for muted inline video */ }
      layer.classList.add('live');
      detector = null;
      try {
        if ('BarcodeDetector' in root && (await root.BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
          detector = new root.BarcodeDetector({ formats: ['qr_code'] });
        }
      } catch (e) { detector = null; }
      running = true;
      loop(my);
    }

    async function readFrame() {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!vw || !vh) return null;
      if (detector) {
        try {
          const codes = await detector.detect(video);
          if (codes.length) return codes[0].rawValue;
        } catch (e) { detector = null; }
      }
      // Use the centre square of the picture (what's inside the on-screen frame, plus margin).
      const side = Math.min(vw, vh);
      const S = Math.min(side, 800);
      canvas.width = canvas.height = S;
      ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, S, S);
      return Core.qrDecodeImage(ctx.getImageData(0, 0, S, S).data, S, S);
    }

    async function loop(my) {
      if (!running || my !== session) return;
      let text = null;
      try { text = await readFrame(); } catch (e) { text = null; }
      if (!running || my !== session) return;
      if (text != null) {
        const game = parseGameLink(text);
        if (game) {
          layer.classList.add('success');
          setTimeout(() => { close(); offerImport(game, 'scan'); }, reduceMotion() ? 0 : 280);
          return;
        }
        if (Date.now() - lastBad > 2500) {
          lastBad = Date.now();
          hint.textContent = 'That code isn’t a License Plate Game code. Scan the code from More › Share This Game.';
          setTimeout(() => { if (running) hint.textContent = HINT; }, 3500);
        }
      }
      timer = setTimeout(() => loop(my), 90);
    }

    function stopStream() {
      running = false;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
      video.srcObject = null;
    }

    function close() {
      session++;
      stopStream();
      layer.classList.remove('open', 'live', 'success');
      docEl.classList.remove('modal-open');
      setTimeout(() => { if (!layer.classList.contains('open')) layer.hidden = true; }, reduceMotion() ? 0 : 280);
    }

    async function fail(reason) {
      close();
      const denied = reason === 'NotAllowedError' || reason === 'SecurityError';
      const r = await showAlert({
        title: denied ? 'Camera access is off' : 'Camera not available',
        message: denied
          ? 'To scan a code, allow camera access when the app asks. If you tapped Don’t Allow, close the app fully, reopen it, tap Scan and choose Allow.\n\nYou can also paste a game link instead.'
          : 'The camera can’t be used here. You can paste a game link instead.',
        buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Paste a Link', style: 'preferred', value: true }],
      });
      if (r.value) pasteGameLink();
    }

    $('scanCancel').addEventListener('click', close);
    $('scanPaste').addEventListener('click', () => { close(); pasteGameLink(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !layer.hidden) close(); });
    // Release the camera whenever the app goes to the background.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && !layer.hidden) close(); });

    return { open, close };
  })();

  $('scanBtn').addEventListener('click', () => Scanner.open());

  /* ---------- Service worker ---------- */

  function setupServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    let updating = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (updating) location.reload();
    });
    const promptUpdate = (worker) => {
      toast({
        text: 'A new version is ready.', duration: Infinity,
        action: { label: 'Update', fn: () => { updating = true; worker.postMessage({ type: 'SKIP_WAITING' }); } },
      });
    };
    navigator.serviceWorker.register('sw.js').then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) promptUpdate(w);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }

  /* ---------- Boot ---------- */

  applyTheme();
  render();
  fitTitle();
  measureDock();
  onViewport();
  onScroll();
  requestPersist();
  Loc.boot();
  Awake.sync();
  GapFill.soon(4000);
  Live.boot();
  TripAlerts.boot();
  setTimeout(() => { try { Wrapped.maybeAuto(); } catch (e) { /* ignore */ } }, 1600);
  // Fill in records for plates found before this version, in this trip and saved ones, once the map data is ready.
  setTimeout(() => {
    try {
      let changed = fillFindInfo(state.game);
      (state.games || []).forEach((g) => { if (g && g.found && fillFindInfo(g)) changed = true; });
      if (changed) saveQuiet();
    } catch (e) { /* never block start-up */ }
  }, 1500);
  setupServiceWorker();
  if (loaded.status === 'recovered') {
    toast({ text: 'Saved data was damaged, so a fresh game was started. The old data was kept aside.', duration: 7000 });
  }
  // Save once at start so a freshly migrated/repaired state is written back.
  if (loaded.status !== 'unavailable') saveState(storage, state);
  checkHashForGame();
  root.addEventListener('hashchange', checkHashForGame);
  setTimeout(askLocationOnce, 900);
  // Keep "Today 2:14 PM" labels current.
  setInterval(() => { if (document.visibilityState === 'visible') render(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });
  if (root.matchMedia) {
    root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  }

  // Hooks used by the automated browser tests.
  root.PlateApp = {
    getState: () => clone(state), resetFlow, Sheet, Scanner, MapView, SvgMap, GLMap, Offline, Loc, Live, Wrapped, TripAlerts, computeAwards, drawPostcard,
    finishTrip: () => finishFlow(),
    openLive: () => Sheet.open(livePage),
    setState: (s) => { state = sanitizeState(s); commit(); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
