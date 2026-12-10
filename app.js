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

  const APP_VERSION = '1.1.0';
  const SCHEMA_VERSION = 1;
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
  ];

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
    };
  });
  const TOTAL = PLATES.length;
  const PLATE_BY_ABBR = Object.create(null);
  PLATES.forEach((p) => { PLATE_BY_ABBR[p.abbr] = p; });
  const byName = (a, b) => PLATE_BY_ABBR[a].name.localeCompare(PLATE_BY_ABBR[b].name);
  const SORTED_PLATES = PLATES.slice().sort((a, b) => a.name.localeCompare(b.name));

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

  function emptyGame() { return { name: '', startedAt: null, found: {} }; }

  function defaultState() {
    return {
      schema: SCHEMA_VERSION,
      game: emptyGame(),
      settings: { appearance: 'system', foundSort: 'alpha' },
      ui: { foundCollapsed: false },
      restore: null,
    };
  }

  /** Accepts anything; returns a valid game object, dropping what doesn't make sense. */
  function sanitizeGame(g) {
    const out = emptyGame();
    if (!g || typeof g !== 'object') return out;
    if (typeof g.name === 'string') out.name = g.name.trim().slice(0, 60);
    if (isTs(g.startedAt)) out.startedAt = g.startedAt;
    if (Array.isArray(g.found)) {
      const now = Date.now();
      g.found.forEach((a) => { const k = String(a).toUpperCase(); if (PLATE_BY_ABBR[k]) out.found[k] = now; });
    } else if (g.found && typeof g.found === 'object') {
      for (const [k, v] of Object.entries(g.found)) {
        const a = String(k).toUpperCase();
        if (PLATE_BY_ABBR[a] && isTs(v)) out.found[a] = v;
      }
    }
    return out;
  }

  function sanitizeState(s) {
    const d = defaultState();
    if (!s || typeof s !== 'object') return d;
    d.game = sanitizeGame(s.game);
    const st = s.settings || {};
    if (['system', 'light', 'dark'].includes(st.appearance)) d.settings.appearance = st.appearance;
    if (['alpha', 'recent'].includes(st.foundSort)) d.settings.foundSort = st.foundSort;
    d.ui.foundCollapsed = !!(s.ui && s.ui.foundCollapsed);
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
  };

  function migrateState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Saved data is not an object');
    let s = raw;
    let v = Number.isInteger(s.schema) && s.schema >= 0 ? s.schema : 0;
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
    try {
      if (!storage) return { state: defaultState(), status: 'unavailable' };
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      return { state: defaultState(), status: 'unavailable' };
    }
    if (raw == null) return { state: defaultState(), status: 'new' };
    try {
      return { state: migrateState(JSON.parse(raw)), status: 'ok' };
    } catch (e) {
      // Keep the unreadable data aside instead of destroying it.
      try { storage.setItem(STORAGE_KEY + '.corrupt', String(raw)); } catch (_) { /* ignore */ }
      return { state: defaultState(), status: 'recovered' };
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
  function markFound(state, abbr, now) {
    if (!PLATE_BY_ABBR[abbr] || state.game.found[abbr]) return state;
    const next = clone(state);
    next.game.found[abbr] = now;
    if (!next.game.startedAt) next.game.startedAt = now;
    next.restore = null; // "restore last game" is only offered until a new plate is found
    return next;
  }

  function markNotFound(state, abbr) {
    if (!state.game.found[abbr]) return state;
    const next = clone(state);
    delete next.game.found[abbr];
    return next;
  }

  function applyReset(state, now) {
    const next = clone(state);
    if (foundCount(state.game) > 0) next.restore = { game: clone(state.game), savedAt: now };
    next.game = { name: state.game.name, startedAt: null, found: {} };
    return next;
  }

  function applyRestore(state) {
    if (!state.restore) return state;
    const next = clone(state);
    next.game = sanitizeGame(state.restore.game);
    next.restore = null;
    return next;
  }

  /** Combine two games: union of plates, keeping the earliest timestamp for each. */
  function mergeGames(a, b) {
    const out = sanitizeGame(a);
    const other = sanitizeGame(b);
    for (const [abbr, ts] of Object.entries(other.found)) {
      out.found[abbr] = out.found[abbr] ? Math.min(out.found[abbr], ts) : ts;
    }
    if (!out.name && other.name) out.name = other.name;
    const starts = [out.startedAt, other.startedAt].filter(isTs);
    out.startedAt = starts.length ? Math.min(...starts) : null;
    return out;
  }

  function applyImport(state, incoming, mode, now) {
    const next = clone(state);
    if (mode === 'merge') {
      next.game = mergeGames(state.game, incoming);
    } else {
      if (foundCount(state.game) > 0) next.restore = { game: clone(state.game), savedAt: now };
      next.game = sanitizeGame(incoming);
    }
    return next;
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

  function encodeGame(game) {
    const g = sanitizeGame(game);
    const bytes = [LINK_FORMAT];
    const mask = new Array(MASK_BYTES).fill(0);
    const idx = [];
    PLATES.forEach((p, i) => { if (g.found[p.abbr]) { mask[i >> 3] |= 1 << (i & 7); idx.push(i); } });
    bytes.push(...mask);
    const mins = idx.map((i) => Math.floor(g.found[PLATES[i].abbr] / 60000));
    const base = mins.length ? Math.min(...mins) : (g.startedAt ? Math.floor(g.startedAt / 60000) : 0);
    pushVarint(bytes, base);
    pushVarint(bytes, g.startedAt ? zig(base - Math.floor(g.startedAt / 60000)) + 1 : 0);
    mins.forEach((m) => pushVarint(bytes, m - base));
    const nameBytes = new TextEncoder().encode(g.name);
    pushVarint(bytes, nameBytes.length);
    bytes.push(...nameBytes);
    return b64urlEncode(Uint8Array.from(bytes));
  }

  function decodeGame(code) {
    const bytes = b64urlDecode(String(code || ''));
    if (bytes.length < 1 + MASK_BYTES) throw new Error('Link is too short');
    if (bytes[0] !== LINK_FORMAT) throw new Error('Unsupported link version');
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
    const clean = sanitizeGame(game);
    if (foundCount(clean) !== idx.length) throw new Error('Link has invalid dates');
    return clean;
  }

  /** Finds "game=…" in a URL, a hash, or any pasted text. Returns the game or null. */
  function parseGameLink(text) {
    const m = /(?:^|[#&?\s])game=([A-Za-z0-9_-]+)/.exec(String(text || ''));
    if (!m) return null;
    try { return decodeGame(m[1]); } catch (e) { return null; }
  }

  /** Reads an exported backup file (or a pasted link). Throws on failure. */
  function parseBackupText(text) {
    const str = String(text || '').trim();
    if (!str) throw new Error('The file is empty.');
    if (str[0] !== '{') {
      const g = parseGameLink(str);
      if (g) return g;
      throw new Error("This doesn't look like a License Plate Game backup.");
    }
    let data;
    try { data = JSON.parse(str); } catch (e) { throw new Error("This backup file is damaged and can't be read."); }
    if (!data || typeof data !== 'object') throw new Error("This doesn't look like a License Plate Game backup.");
    const g = data.game || (data.found ? data : null);
    if (!g || typeof g !== 'object' || !g.found) throw new Error("This doesn't look like a License Plate Game backup.");
    return sanitizeGame(g);
  }

  function makeBackup(state, now) {
    return {
      app: 'plate-spotter',
      schema: SCHEMA_VERSION,
      exportedAt: new Date(now).toISOString(),
      game: clone(state.game),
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
      canada: n - us, canadaTotal: PLATES.filter((p) => p.country === 'Canada').length,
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
    computeStats, formatFoundTime, formatDuration,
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
    restore: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 108-8 8 8 0 00-5.7 2.3L4 8.6M4 4v4.6h4.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor"/></svg>',
    scan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5V6a2 2 0 012-2h2.5M15.5 4H18a2 2 0 012 2v2.5M20 15.5V18a2 2 0 01-2 2h-2.5M8.5 20H6a2 2 0 01-2-2v-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 8h3v3H8zM13 13h3v3h-3zM13 8h3v3h-3zM8 13h3v3H8z" fill="currentColor"/></svg>',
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
    if (!saveState(storage, state) && !saveWarned) {
      saveWarned = true;
      toast({ text: "Couldn't save on this device. Check that Private Browsing is off.", duration: 6000 });
    }
    render(opts || {});
    Sheet.refresh();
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
    el.innerHTML = (opts.icon ? '<span class="toast-icon ' + opts.icon + '">' + ICON[opts.icon] + '</span>' : '') +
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
        if (lastFocus && lastFocus.focus && lastFocus.id === 'menuBtn') lastFocus.focus({ preventScroll: true });
      }, reduceMotion() ? 0 : 320);
    }
    function slide(el, from, to) {
      if (reduceMotion()) return Promise.resolve();
      return el.animate([{ transform: from }, { transform: to }], { duration: 320, easing: EASE }).finished.catch(() => {});
    }
    function push(page) {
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

  /* ---------- Main list rendering ---------- */

  const lookingList = $('lookingList');
  const foundList = $('foundList');
  const rowEls = new Map();

  function rowFor(p) {
    let li = rowEls.get(p.abbr);
    if (!li) {
      li = document.createElement('li');
      li.className = 'row-item';
      li.dataset.abbr = p.abbr;
      li.innerHTML =
        '<button type="button" class="row">' +
          '<span class="plate-badge">' + p.abbr + '</span>' +
          '<span class="row-main">' +
            '<span class="row-title"><span class="row-name">' + esc(p.name) + '</span>' +
              (p.country === 'Canada' ? '<span class="tag">Canada</span>' : '') + '</span>' +
            '<span class="row-sub"></span>' +
          '</span>' +
          '<span class="check" aria-hidden="true">' + ICON.check + '</span>' +
        '</button>';
      rowEls.set(p.abbr, li);
    }
    return li;
  }

  function updateRow(li, p, ts, now) {
    const found = !!ts;
    li.classList.toggle('found', found);
    const btn = li.firstElementChild;
    btn.setAttribute('aria-pressed', String(found));
    const when = found ? formatFoundTime(ts, now) : '';
    btn.setAttribute('aria-label', p.name + ', ' + p.abbr + (found ? ', found ' + when + '. Tap to move back to Still Looking.' : ', not found yet. Tap to mark found.'));
    const sub = li.querySelector('.row-sub');
    if (sub.textContent !== when) sub.textContent = when;
    sub.hidden = !found;
  }

  function measure() {
    const m = new Map();
    rowEls.forEach((li) => { if (li.isConnected && li.offsetParent) m.set(li, li.getBoundingClientRect().top); });
    document.querySelectorAll('.flip').forEach((el) => { if (el.offsetParent) m.set(el, el.getBoundingClientRect().top); });
    return m;
  }

  function playFlip(first, movedAbbr) {
    if (!first || reduceMotion()) return;
    const els = new Set([...rowEls.values()].filter((li) => li.isConnected && li.offsetParent));
    document.querySelectorAll('.flip').forEach((el) => { if (el.offsetParent) els.add(el); });
    els.forEach((el) => {
      const top = el.getBoundingClientRect().top;
      const isMoved = el.dataset && el.dataset.abbr === movedAbbr;
      if (!first.has(el)) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
        return;
      }
      const dy = first.get(el) - top;
      if (Math.abs(dy) < 0.5 && !isMoved) return;
      if (isMoved) {
        el.classList.add('flying');
        el.animate(
          [{ transform: 'translateY(' + dy + 'px) scale(1.02)' }, { transform: 'translateY(0) scale(1)' }],
          { duration: 380, easing: EASE }
        ).finished.then(() => el.classList.remove('flying'), () => el.classList.remove('flying'));
      } else {
        el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }], { duration: 280, easing: EASE });
      }
    });
  }

  function render(opts) {
    opts = opts || {};
    const first = opts.animate ? measure() : null;
    const now = Date.now();
    const found = state.game.found;
    const filter = query ? new Set(searchPlates(query).map((r) => r.abbr)) : null;
    const filtering = !!filter;

    const looking = [], foundRows = [];
    for (const p of SORTED_PLATES) {
      const li = rowFor(p);
      updateRow(li, p, found[p.abbr], now);
      if (filter && !filter.has(p.abbr)) { if (li.isConnected) li.remove(); continue; }
      (found[p.abbr] ? foundRows : looking).push(li);
    }
    if (state.settings.foundSort === 'recent') {
      foundRows.sort((a, b) => found[b.dataset.abbr] - found[a.dataset.abbr]);
    }
    syncList(lookingList, looking);
    syncList(foundList, foundRows);

    const n = foundCount(state.game);
    const collapsed = state.ui.foundCollapsed && !filtering;
    foundList.hidden = collapsed || foundRows.length === 0;
    const toggle = $('foundToggle');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.classList.toggle('collapsed', collapsed);
    $('lookingCount').textContent = filtering ? looking.length + ' match' + (looking.length === 1 ? '' : 'es') : String(TOTAL - n);
    $('foundCount').textContent = filtering ? foundRows.length + ' match' + (foundRows.length === 1 ? '' : 'es') : String(n);

    const lookEmpty = $('lookingEmpty');
    const foundEmpty = $('foundEmpty');
    if (looking.length === 0) {
      lookEmpty.hidden = false;
      lookEmpty.textContent = filtering
        ? (foundRows.length ? 'No unfound plates match “' + query.trim() + '”.' : 'No plates match “' + query.trim() + '”.')
        : 'You found every plate. What a trip!';
    } else lookEmpty.hidden = true;
    lookingList.hidden = looking.length === 0;
    foundEmpty.hidden = !(foundRows.length === 0 && !collapsed && !filtering);
    foundEmpty.textContent = 'Tap a plate above or type its name to mark it found.';
    $('foundSection').hidden = filtering && foundRows.length === 0 && looking.length > 0;

    renderHeader(n);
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

  // Shrink a long large title (down to 26px) so it stays on one line; wrap only if still too long.
  function fitTitle() {
    const lt = $('largeTitle');
    lt.style.fontSize = '';
    lt.style.lineHeight = '';
    lt.style.whiteSpace = 'nowrap';
    let size = 34;
    while (size > 26 && lt.scrollWidth > lt.clientWidth) {
      size -= 1;
      lt.style.fontSize = size + 'px';
      lt.style.lineHeight = Math.round(size * 1.2) + 'px';
    }
    lt.style.whiteSpace = '';
  }
  root.addEventListener('resize', () => fitTitle());

  function renderHeader(n) {
    const title = state.game.name || 'The License Plate Game';
    const lt = $('largeTitle');
    if (lt.textContent !== title) {
      lt.textContent = title;
      fitTitle();
    }
    $('navTitle').textContent = title;
    $('heroEyebrow').hidden = !state.game.name;
    document.title = state.game.name ? state.game.name + ' · The License Plate Game' : 'The License Plate Game';
    $('progressCount').textContent = String(n);
    $('progressPct').textContent = Math.round((n / TOTAL) * 100) + '%';
    $('navSub').textContent = n + ' of ' + TOTAL;
    const ring = $('progressRing');
    const c = 2 * Math.PI * 18;
    ring.style.strokeDasharray = c.toFixed(2);
    ring.style.strokeDashoffset = (c * (1 - n / TOTAL)).toFixed(2);
    const prog = $('progress');
    prog.setAttribute('aria-valuenow', String(n));
    prog.setAttribute('aria-valuetext', n + ' of ' + TOTAL + ' plates found');
    prog.classList.toggle('complete', n === TOTAL);
  }

  /* ---------- Finding / un-finding ---------- */

  const snapshot = () => clone({ game: state.game, restore: state.restore });
  const restoreSnap = (s) => { state.game = s.game; state.restore = s.restore; };

  function findPlate(abbr) {
    const p = PLATE_BY_ABBR[abbr];
    if (state.game.found[abbr]) return false;
    const before = snapshot();
    const prev = foundCount(state.game);
    state = markFound(state, abbr, Date.now());
    commit({ animate: true, moved: abbr });
    requestPersist();
    toast({
      text: 'Found ' + p.name, icon: 'check', duration: 5000,
      action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit({ animate: true, moved: abbr }); } },
    });
    celebrateProgress(prev, foundCount(state.game));
    return true;
  }

  function unfindPlate(abbr) {
    const p = PLATE_BY_ABBR[abbr];
    const before = snapshot();
    state = markNotFound(state, abbr);
    commit({ animate: true, moved: abbr });
    toast({
      text: p.name + ' moved back to Still Looking', duration: 5000,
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
          title: 'You found all 53!',
          message: 'Every state, DC, Ontario and Québec' + (s.runningMs >= 60000 ? ' in ' + formatDuration(s.runningMs) : '') + '. What a road trip!',
          buttons: [{ label: 'Hooray!', style: 'cancel' }],
        });
      }, 450);
    }
  }

  function onListClick(e) {
    const li = e.target.closest('.row-item');
    if (!li) return;
    const abbr = li.dataset.abbr;
    if (state.game.found[abbr]) unfindPlate(abbr); else findPlate(abbr);
  }
  lookingList.addEventListener('click', onListClick);
  foundList.addEventListener('click', onListClick);

  $('foundToggle').addEventListener('click', () => {
    if (query) return;
    state.ui.foundCollapsed = !state.ui.foundCollapsed;
    commit();
    if (!state.ui.foundCollapsed && !reduceMotion()) {
      foundList.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: EASE });
    }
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
      '<span class="plate-badge small">' + abbr + '</span>' +
      '<span class="sug-name">' + esc(p.name) + (p.country === 'Canada' ? ' <span class="tag">Canada</span>' : '') + '</span>' +
      (isFound ? '<span class="sug-found">' + ICON.check + 'Found</span>' : '') +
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
  function fitPanel() {
    if (panel.hidden) return;
    const vv = root.visualViewport;
    const visibleBottom = vv ? vv.offsetTop + vv.height : root.innerHeight;
    const top = panel.getBoundingClientRect().top;
    panel.style.maxHeight = Math.max(132, visibleBottom - top - 12) + 'px';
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
    if (activeIndex >= 0 && panelItems[activeIndex]) { addFromQuickAdd(panelItems[activeIndex]); return; }
    const r = resolveInput(input.value);
    if (r.kind === 'empty') return;
    if (r.kind === 'match') { addFromQuickAdd(r.abbr); return; }
    if (r.kind === 'ambiguous') {
      const wa = r.abbrs.length === 2 && r.abbrs.includes('WA') && r.abbrs.includes('DC');
      showSuggestions(r.abbrs, wa ? 'Washington state or DC?' : r.abbrs.length === 1 ? 'Did you mean…' : 'Which one did you mean?');
      return;
    }
    showPanelMessage('No match for “' + input.value.trim() + '”', 'Check the spelling, or try the abbreviation (like TX or ON).');
  });

  // Tapping a suggestion must not blur the input (keeps the keyboard up).
  panel.addEventListener('mousedown', (e) => e.preventDefault());
  panel.addEventListener('click', (e) => {
    const li = e.target.closest('.sug');
    if (li) addFromQuickAdd(li.dataset.abbr);
  });

  function addFromQuickAdd(abbr) {
    const p = PLATE_BY_ABBR[abbr];
    input.value = '';
    hidePanel();
    if (document.activeElement !== input) input.focus({ preventScroll: true });
    if (state.game.found[abbr]) {
      setQuery('');
      toast({ text: 'Already found ' + p.name + '!', icon: 'info', duration: 2500 });
      return;
    }
    query = '';
    clearBtn.hidden = true;
    findPlate(abbr);
  }

  clearBtn.addEventListener('mousedown', (e) => e.preventDefault());
  clearBtn.addEventListener('click', () => {
    input.value = '';
    setQuery('');
    hidePanel();
    input.focus();
  });

  /* ---------- Header: large title that collapses on scroll ---------- */

  const navbar = $('navbar');
  const largeTitle = $('largeTitle');
  const searchWrap = $('searchWrap');
  let ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = root.scrollY;
      const navH = navbar.offsetHeight;
      const titleBottom = $('hero').offsetTop + largeTitle.offsetTop + largeTitle.offsetHeight;
      docEl.classList.toggle('title-collapsed', y + navH > titleBottom - 6);
      const stickAt = $('hero').offsetTop + $('hero').offsetHeight - navH;
      searchWrap.classList.toggle('stuck', y > stickAt + 1);
      // iOS-style stretch when pulling down past the top.
      largeTitle.style.transform = y < 0 ? 'scale(' + (1 + Math.min(-y, 90) / 600) + ')' : '';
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
    fitPanel();
  }
  if (root.visualViewport) {
    root.visualViewport.addEventListener('resize', onViewport);
    root.visualViewport.addEventListener('scroll', onViewport);
  }

  /* ---------- Theme ---------- */

  function applyTheme() {
    const a = state.settings.appearance;
    if (a === 'system') delete docEl.dataset.theme; else docEl.dataset.theme = a;
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((m) => {
      if (!m.dataset.media) m.dataset.media = m.getAttribute('media') || '';
      if (a === 'system') {
        m.setAttribute('media', m.dataset.media);
        m.setAttribute('content', m.dataset.media.includes('dark') ? '#000000' : '#f2f2f7');
      } else {
        m.removeAttribute('media');
        m.setAttribute('content', a === 'dark' ? '#000000' : '#f2f2f7');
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
  const gameLink = () => appUrl() + '#game=' + encodeGame(state.game);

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
    let game;
    try {
      if (file.size > 1e6) throw new Error('That file is too large to be a backup.');
      game = parseBackupText(await file.text());
    } catch (e) {
      await showAlert({ title: "Couldn't import backup", message: e.message || 'The file could not be read.', buttons: [{ label: 'OK', style: 'cancel' }] });
      return;
    }
    offerImport(game, 'backup');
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
    const n = foundCount(incoming);
    const cur = foundCount(state.game);
    const what = source === 'backup' ? 'Import this backup?' : 'Import this game?';
    const label = incoming.name ? '“' + incoming.name + '”\n' : '';
    const handoff = source === 'link' && link && inSafariTab();
    const note = handoff ? '\n\nThis opened in Safari. If you play from the Home Screen app, choose “Copy for Home Screen App” instead.' : '';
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
        message: label + n + ' of ' + TOTAL + ' found.\nYour current game has ' + cur + ' found.' + note,
        buttons: [
          { label: 'Replace My Game', style: 'destructive', value: 'replace' },
          { label: 'Merge Both Lists', style: 'default', value: 'merge' },
        ].concat(handoff ? [copyBtn] : [], [{ label: 'Cancel', style: 'cancel', value: null }]),
      });
      mode = r.value;
    }
    if (mode === 'copy') {
      const copied = await copyText(link);
      await showAlert({
        title: copied ? 'Link copied' : 'Copy this link',
        message: (copied ? '' : link + '\n\n') + 'Now open The License Plate Game from your Home Screen and tap ☰ › Paste Game Link.',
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
      text: (mode === 'merge' ? 'Merged. ' : 'Imported. ') + total + ' of ' + TOTAL + ' found.', icon: 'check', duration: 6000,
      action: { label: 'Undo', undo: true, fn: () => { restoreSnap(before); commit(); } },
    });
  }

  async function checkHashForGame() {
    const m = /[#&]game=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return;
    // Strip the hash right away so a refresh never re-triggers the prompt.
    history.replaceState(null, '', location.pathname + location.search);
    let game;
    try { game = decodeGame(m[1]); } catch (e) {
      await showAlert({ title: "This game link didn't work", message: 'It may have been cut off when it was copied. Ask for the link again.', buttons: [{ label: 'OK', style: 'cancel' }] });
      return;
    }
    offerImport(game, 'link', location.origin + location.pathname + '#game=' + m[1]);
  }

  /* ---------- Reset and restore ---------- */

  async function resetFlow() {
    const a = await showAlert({
      title: 'Reset game?', message: 'This will clear all found plates.',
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

  async function editName() {
    const r = await showAlert({
      title: 'Game Name',
      message: 'Shown at the top of the screen and included when you share progress.',
      input: { value: state.game.name, placeholder: 'e.g. Florida Road Trip 2026', maxLength: 60, autocapitalize: 'words' },
      buttons: [{ label: 'Cancel', style: 'cancel', value: false }, { label: 'Save', style: 'preferred', value: true }],
    });
    if (!r.value) return;
    state.game.name = r.text.trim().slice(0, 60);
    commit();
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

  const menuPage = {
    title: 'Menu',
    render() {
      const restore = state.restore
        ? group(cell({ action: 'restore', icon: 'restore', color: 'var(--teal)', label: 'Restore Last Game', value: foundCount(state.restore.game) + ' found' }),
          null, 'Available until you find a new plate.')
        : '';
      return '<div class="page-pad">' +
        group(
          cell({ action: 'name', icon: 'pencil', color: 'var(--orange)', label: 'Game Name', value: state.game.name || 'None', chevron: true }) +
          cell({ action: 'stats', icon: 'chart', color: 'var(--green)', label: 'Statistics', chevron: true })) +
        group(
          cell({ action: 'shareGame', icon: 'qr', color: 'var(--blue)', label: 'Share Game', value: foundCount(state.game) + ' of ' + TOTAL, chevron: true }) +
          cell({ action: 'shareApp', icon: 'share', color: 'var(--indigo)', label: 'Share App' }),
          'Share', 'Share Game hands your progress to a passenger. Share App sends a link for a fresh game.') +
        group(
          cell({ action: 'scan', icon: 'scan', color: 'var(--teal)', label: 'Scan Game Code' }) +
          cell({ action: 'pasteLink', icon: 'link', color: 'var(--teal)', label: 'Paste Game Link' }),
          'Join a Game', 'Get someone’s game into this app. Scanning with the regular Camera app opens Safari instead, which keeps a separate game.') +
        group(
          cell({ action: 'export', icon: 'export', color: 'var(--gray)', label: 'Export Backup' }) +
          cell({ action: 'import', icon: 'import', color: 'var(--gray)', label: 'Import Backup' }),
          'Backup') +
        group(cell({ action: 'settings', icon: 'gear', color: 'var(--gray)', label: 'Settings', chevron: true })) +
        restore +
        '<div class="danger-zone">' + group(cell({ action: 'reset', label: 'Reset Game', cls: 'destructive centered' })) + '</div>' +
        '<p class="version">The License Plate Game ' + APP_VERSION + '</p>' +
        '</div>';
    },
    actions: {
      name: editName,
      stats: () => Sheet.push(statsPage),
      shareGame: () => Sheet.push(sharePage),
      shareApp: shareApp,
      export: exportBackup,
      import: () => fileInput.click(),
      scan: () => Scanner.open(),
      pasteLink: pasteGameLink,
      settings: () => Sheet.push(settingsPage),
      restore: restoreFlow,
      reset: resetFlow,
    },
  };

  function statRow(label, value, sub) {
    return '<div class="cell static"><span class="cell-label">' + esc(label) + '</span><span class="cell-value strong">' + esc(value) +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></div>';
  }

  const statsPage = {
    title: 'Statistics',
    render() {
      const now = Date.now();
      const s = computeStats(state.game, now);
      const c = 2 * Math.PI * 52;
      const plate = (x) => (x ? PLATE_BY_ABBR[x.abbr].name : '—');
      return '<div class="page-pad">' +
        '<div class="stats-hero">' +
          '<svg class="big-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-track"/>' +
          '<circle cx="60" cy="60" r="52" class="ring-fill" style="stroke-dasharray:' + c.toFixed(2) + ';stroke-dashoffset:' + (c * (1 - s.found / TOTAL)).toFixed(2) + '"/></svg>' +
          '<div class="stats-hero-text"><strong>' + s.percent + '%</strong><span>' + s.found + ' of ' + TOTAL + '</span></div>' +
        '</div>' +
        group(
          statRow('Total Found', s.found + ' of ' + TOTAL) +
          statRow('Percent Complete', s.percent + '%') +
          statRow('Still Looking', String(s.remaining)) +
          statRow('Found Today', String(s.today))) +
        group(
          statRow('US States + DC', s.us + ' of ' + s.usTotal) +
          statRow('Canada', s.canada + ' of ' + s.canadaTotal)) +
        group(
          statRow('First Plate', plate(s.first), s.first ? formatFoundTime(s.first.ts, now) : '') +
          statRow('Most Recent', plate(s.latest), s.latest ? formatFoundTime(s.latest.ts, now) : '') +
          statRow('Game Running', formatDuration(s.runningMs), s.startedAt ? 'since ' + formatFoundTime(s.startedAt, now) : 'starts with your first plate')) +
        '</div>';
    },
  };

  function segmented(name, options, current) {
    return '<div class="segmented" role="radiogroup">' + options.map(([v, l]) =>
      '<button type="button" role="radio" aria-checked="' + (v === current) + '" class="' + (v === current ? 'selected' : '') + '" data-action="' + name + '" data-value="' + v + '">' + esc(l) + '</button>').join('') + '</div>';
  }

  const settingsPage = {
    title: 'Settings',
    render() {
      const persist = persistStatus === 'granted' ? 'Protected' : persistStatus === 'denied' ? 'Standard' : 'Checking…';
      return '<div class="page-pad">' +
        '<h3 class="group-header">Appearance</h3>' +
        '<div class="cell-group pad">' + segmented('appearance', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], state.settings.appearance) + '</div>' +
        '<p class="group-footer">System follows your iPhone’s Light/Dark setting.</p>' +
        '<h3 class="group-header">Sort Found Plates</h3>' +
        '<div class="cell-group pad">' + segmented('foundSort', [['alpha', 'A to Z'], ['recent', 'Recently Found']], state.settings.foundSort) + '</div>' +
        group(statRow('Saved On', 'This device') + statRow('Storage', persist), 'Your Data',
          'Progress saves automatically after every change. Use Export Backup now and then for extra safety.') +
        '</div>';
    },
    mounted() {
      if (persistStatus === 'unknown' && navigator.storage && navigator.storage.persisted) {
        navigator.storage.persisted().then((p) => { persistStatus = p ? 'granted' : 'denied'; Sheet.refresh(); }).catch(() => {});
      }
    },
    actions: {
      appearance: (el) => { state.settings.appearance = el.dataset.value; applyTheme(); commit(); },
      foundSort: (el) => { state.settings.foundSort = el.dataset.value; commit({ animate: true }); },
    },
  };

  const sharePage = {
    title: 'Share Game',
    render() {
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
        '<p class="group-footer"><strong>Passenger has the app?</strong> They open The License Plate Game from their Home Screen, tap the scan button in the top-left corner, and point it at this code.</p>' +
        '<p class="group-footer"><strong>Sending a link instead?</strong> They copy the link from Messages, open the app, and tap ☰ › Paste Game Link. Tapping the link itself opens Safari, which keeps a separate game.</p>' +
        '</div>';
    },
    actions: {
      share: shareGame,
      copy: async () => { toast(await copyText(gameLink()) ? { text: 'Link copied', icon: 'check' } : { text: "Couldn't copy the link" }); },
    },
  };

  /* ---------- In-app QR scanner ----------
   * Home Screen web apps can't receive links (iOS opens them in Safari), so the
   * passenger scans the code from inside the app instead. */

  const Scanner = (function () {
    const layer = $('scanner');
    const video = $('scanVideo');
    const hint = $('scanHint');
    const HINT = 'On the other phone, open ☰ › Share Game, then fit the code inside the square.';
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
          hint.textContent = 'That code isn’t a License Plate Game code. Scan the code from ☰ › Share Game.';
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
  $('menuBtn').addEventListener('click', () => { hidePanel(); Sheet.open(menuPage); });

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
  onViewport();
  onScroll();
  requestPersist();
  setupServiceWorker();
  if (loaded.status === 'recovered') {
    toast({ text: 'Saved data was damaged, so a fresh game was started. The old data was kept aside.', duration: 7000 });
  }
  // Save once at start so a freshly migrated/repaired state is written back.
  if (loaded.status !== 'unavailable') saveState(storage, state);
  checkHashForGame();
  root.addEventListener('hashchange', checkHashForGame);
  // Keep "Today 2:14 PM" labels current.
  setInterval(() => { if (document.visibilityState === 'visible') render(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });
  if (root.matchMedia) {
    root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  }

  // Hooks used by the automated browser tests.
  root.PlateApp = { getState: () => clone(state), resetFlow, Sheet, Scanner };
})(typeof window !== 'undefined' ? window : globalThis);
