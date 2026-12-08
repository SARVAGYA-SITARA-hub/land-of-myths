// Central application state, data cache, and persisted reader preferences.

const cache = {
  library: null,
  search: null,
  comics: null,
  books: {},
  lore: {}
};

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path} (${res.status})`);
  return res.json();
}

async function fetchLiveChapters(bookKey = '') {
  const cfg = window.SITE_AUTH || {};
  const url = (cfg.url || '').replace(/\/+$/, '');
  const key = cfg.anonKey || '';
  if (!url || !key || url.includes('YOUR_PROJECT_ID')) return [];
  const filter = bookKey ? `book_key=eq.${encodeURIComponent(bookKey)}&` : '';
  const cols = bookKey
    ? 'book_key,chapter_num,title,body_html,illustration_url,words,read_mins'
    : 'book_key,chapter_num,title,words,read_mins';
  try {
    const r = await fetch(`${url}/rest/v1/chapters?${filter}select=${cols}&order=chapter_num.asc`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!r.ok) return [];
    const rows = await r.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function mergeChaptersList(baseChapters, liveRows) {
  if (!liveRows.length) return baseChapters;
  const map = new Map((baseChapters || []).map(c => [Number(c.n), { ...c }]));
  for (const row of liveRows) {
    const n = Number(row.chapter_num);
    if (row.title === '__DELETED__') {
      map.delete(n);
    } else {
      const prev = map.get(n) || {};
      const rawTitle = String(row.title || '');
      const isAdvance = /^\[ADVANCE\]\s*/i.test(rawTitle) || !!prev.isAdvance;
      const cleanTitle = rawTitle.replace(/^\[ADVANCE\]\s*/i, '');
      map.set(n, {
        ...prev,
        n,
        title: cleanTitle,
        isAdvance,
        words: row.words ?? prev.words ?? 0,
        readMins: row.read_mins ?? prev.readMins ?? 1,
        ...(row.body_html !== undefined ? { html: row.body_html } : {}),
        ...(row.illustration_url !== undefined ? { illustration_url: row.illustration_url } : {})
      });
    }
  }
  return [...map.values()].sort((a, b) => a.n - b.n);
}

async function fetchLivePlates() {
  const cfg = window.SITE_AUTH || {};
  const url = (cfg.url || '').replace(/\/+$/, '');
  const key = cfg.anonKey || '';
  if (!url || !key || url.includes('YOUR_PROJECT_ID')) return [];
  try {
    const r = await fetch(`${url}/rest/v1/gallery_plates?select=id,book_key,src,caption,alt,created_at&order=created_at.desc`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!r.ok) return [];
    const rows = await r.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function invalidateBookCache(bookKey = '') {
  cache.library = null;
  cache.search = null;
  cache.comics = null;
  if (bookKey) delete cache.books[bookKey];
  else cache.books = {};
}

export async function getComicEpisodes(bookKey = '') {
  if (!cache.comics) {
    const cfg = window.SITE_AUTH || {};
    const url = (cfg.url || '').replace(/\/+$/, '');
    const key = cfg.anonKey || '';
    if (!url || !key || url.includes('YOUR_PROJECT_ID')) {
      cache.comics = [];
    } else {
      try {
        const r = await fetch(`${url}/rest/v1/comic_episodes?select=id,book_key,episode_num,title,summary,pages,created_at,updated_at&order=episode_num.asc`, {
          headers: { apikey: key, Authorization: `Bearer ${key}` }
        });
        const rows = r.ok ? await r.json() : [];
        cache.comics = Array.isArray(rows) ? rows : [];
      } catch {
        cache.comics = [];
      }
    }
  }
  return bookKey ? cache.comics.filter(ep => ep.book_key === bookKey) : cache.comics;
}

export async function getLibrary() {
  if (!cache.library) {
    const [lib, liveAll, livePlates] = await Promise.all([
      fetchJson('data/library.json'),
      fetchLiveChapters(''),
      fetchLivePlates()
    ]);
    if (Array.isArray(lib.books)) {
      for (const b of lib.books) {
        const rows = liveAll.filter(r => r.book_key === b.key);
        if (rows.length) {
          b.chapters = mergeChaptersList(b.chapters, rows);
          b.chaptersCount = b.chapters.length;
          b.words = b.chapters.reduce((s, c) => s + (c.words || 0), 0);
        }
        const plateRows = livePlates.filter(p => p.book_key === b.key);
        if (plateRows.length) {
          const existing = Array.isArray(b.plates) ? b.plates : [];
          const seen = new Set(existing.map(p => p.src));
          const merged = plateRows
            .filter(p => !seen.has(p.src))
            .map(p => ({
              id: p.id,
              src: p.src,
              caption: p.caption,
              alt: p.alt || p.caption,
              book: b.key,
              bookTitle: b.short || b.title,
              isLive: true
            }));
          b.plates = [...merged, ...existing];
        }
      }
    }
    cache.library = lib;
  }
  return cache.library;
}

export async function getSearchIndex() {
  if (!cache.search) {
    const [base, lib] = await Promise.all([
      fetchJson('data/search.json'),
      getLibrary().catch(() => null)
    ]);
    if (!lib || !Array.isArray(lib.books)) {
      cache.search = base;
    } else {
      const byRoute = new Map(base.map(item => [item.r, item]));
      const validChapterRoutes = new Set();
      for (const b of lib.books) {
        const label = `${b.short || b.title} · chapter`;
        for (const c of (b.chapters || [])) {
          const r = `#/read/${b.key}/${c.n}`;
          validChapterRoutes.add(r);
          const prev = byRoute.get(r);
          const title = `${c.n}. ${c.title}`;
          if (!prev) {
            byRoute.set(r, { k: label, t: title, r, s: `${b.short || b.title} Chapter ${c.n}: ${c.title}` });
          } else if (prev.t !== title) {
            byRoute.set(r, { ...prev, t: title });
          }
        }
      }
      cache.search = [...byRoute.values()].filter(item => {
        if (item.k && item.k.includes('chapter') && item.r?.startsWith('#/read/')) {
          return validChapterRoutes.has(item.r);
        }
        return true;
      });
    }
  }
  return cache.search;
}

export async function getBookChapters(bookKey) {
  if (!cache.books[bookKey]) {
    const [bookData, liveRows] = await Promise.all([
      fetchJson(`data/books/${bookKey}.json`),
      fetchLiveChapters(bookKey)
    ]);
    if (liveRows.length) {
      bookData.chapters = mergeChaptersList(bookData.chapters, liveRows);
    }
    cache.books[bookKey] = bookData;
  }
  return cache.books[bookKey];
}

export async function getBookLore(bookKey) {
  if (!cache.lore[bookKey]) {
    cache.lore[bookKey] = await fetchJson(`data/lore/${bookKey}.json`);
  }
  return cache.lore[bookKey];
}

// ---------- LocalStorage helpers ----------
function readLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

// Reading Positions: { [ch]: { y, pct, at } }
export function getBookPositions(bookKey) {
  return readLS(`lom-pos-${bookKey}`, {});
}

export function saveChapterPosition(bookKey, ch, y, pct) {
  const store = getBookPositions(bookKey);
  const prev = store[ch];
  const roundedPct = Math.round(Math.max(0, Math.min(100, pct)));
  if (y < 40 && roundedPct <= 0 && (!prev || !prev.pct)) return;
  if (y < 40 && prev && prev.pct > 0) return;
  store[ch] = { y: Math.round(y), pct: roundedPct, at: Date.now() };
  writeLS(`lom-pos-${bookKey}`, store);
}

export function getMostRecentRead(library) {
  let best = null;
  for (const b of library.books) {
    const pos = getBookPositions(b.key);
    for (const [ch, v] of Object.entries(pos)) {
      if (v && typeof v.at === 'number' && (!best || v.at > best.at)) {
        best = { book: b, ch: Number(ch), pct: v.pct || 0, y: v.y || 0, at: v.at };
      }
    }
  }
  return best;
}

// Bookmarks: number[]
export function getBookmarks(bookKey) {
  return readLS(`lom-bm-${bookKey}`, []);
}

export function toggleBookmark(bookKey, ch) {
  const list = getBookmarks(bookKey);
  const idx = list.indexOf(ch);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(ch);
  list.sort((a, b) => a - b);
  writeLS(`lom-bm-${bookKey}`, list);
  return idx < 0;
}

// Reader Marginalia Notes: { [ch]: [{ id, text, at }] }
export function getMarginNotes(bookKey, ch) {
  const all = readLS(`lom-notes-${bookKey}`, {});
  return all[ch] || [];
}

export function addMarginNote(bookKey, ch, text) {
  const all = readLS(`lom-notes-${bookKey}`, {});
  const list = all[ch] || [];
  list.unshift({ id: Date.now().toString(36), text: text.trim(), at: new Date().toISOString() });
  all[ch] = list;
  writeLS(`lom-notes-${bookKey}`, all);
  return list;
}

export function deleteMarginNote(bookKey, ch, id) {
  const all = readLS(`lom-notes-${bookKey}`, {});
  all[ch] = (all[ch] || []).filter(item => item.id !== id);
  writeLS(`lom-notes-${bookKey}`, all);
  return all[ch];
}

// Typography Studio Settings
const DEFAULT_TYPO = {
  font: 'serif',      // serif | sans | mono
  size: 108,          // percent 85..150
  leading: 1.78,      // 1.55..2.05
  measure: '68ch'     // 58ch | 68ch | 80ch
};

export function getTypoPrefs() {
  return Object.assign({}, DEFAULT_TYPO, readLS('lom-typo', {}));
}

export function saveTypoPrefs(next) {
  const merged = Object.assign({}, getTypoPrefs(), next);
  writeLS('lom-typo', merged);
  return merged;
}

// Spoiler Shield per book: { enabled: bool, upTo: number }
export function getSpoilerShield(bookKey, defaultMax) {
  return readLS(`lom-shield-${bookKey}`, { enabled: false, upTo: defaultMax || 1 });
}

export function saveSpoilerShield(bookKey, state) {
  writeLS(`lom-shield-${bookKey}`, state);
}

// Preferences: surface, sheet, motion
export function setMotionPref(val) {
  document.documentElement.setAttribute('data-motion', val);
  try { localStorage.setItem('lom-motion', val); } catch {}
}

export function setSurfacePref(val) {
  document.documentElement.setAttribute('data-surface', val);
  try { localStorage.setItem('lom-surface', val); } catch {}
}

export function setSheetPref(val) {
  document.documentElement.setAttribute('data-sheet', val);
  try { localStorage.setItem('lom-sheet', val); } catch {}
}

// Reader Roles (Archetypes) & Level System
export const READER_ROLES = [
  {
    key: 'archivist',
    name: 'Archivist',
    icon: '📜',
    fontLabel: 'Classic Manuscript Serif',
    perk: 'Citation Copier',
    desc: 'Unlocks a 1-click Copy Citation button inside the Chapter Reader.'
  },
  {
    key: 'seer',
    name: 'Seer',
    icon: '👁',
    fontLabel: 'Crisp Geometric Sans',
    perk: 'Fate-Thread Sight',
    desc: 'Reveals live completion % and next-unread chapter badges on Library cards.'
  },
  {
    key: 'shadow',
    name: 'Shadow',
    icon: '🗡',
    fontLabel: 'Noir Terminal Mono',
    perk: 'Spoiler Veil Piercer',
    desc: 'Unlocks a 1-click Reveal All Spoilers button in reader discussions.'
  },
  {
    key: 'wayfarer',
    name: 'Wayfarer',
    icon: '🧭',
    fontLabel: 'Editorial Humanist',
    perk: 'Cosmic Jump Compass',
    desc: 'Unlocks a Surprise Me (Random Chapter) portal in the topbar & sidebar.'
  },
  {
    key: 'error',
    name: 'Error',
    icon: '⚠',
    fontLabel: 'Anomaly Glitch Mono',
    perk: '2 Advance Chapters',
    desc: 'Unlocks up to 2 unreleased advance chapters before public release (when queued).'
  }
];

export function isChapterUnlocked(ch, allChapters = []) {
  if (!ch || !ch.isAdvance) return true;
  if (getPersonaPref() !== 'error') return false;
  const adv = (allChapters || []).filter(c => c.isAdvance).sort((a, b) => a.n - b.n);
  const idx = adv.findIndex(c => c.n === ch.n);
  return idx >= 0 && idx < 2;
}

export function getPersonaPref() {
  try {
    const v = localStorage.getItem('lom-persona');
    if (READER_ROLES.some(r => r.key === v)) return v;
  } catch {}
  return 'seer';
}

export function setPersonaPref(val) {
  const safe = READER_ROLES.some(r => r.key === val) ? val : 'seer';
  document.documentElement.setAttribute('data-persona', safe);
  try { localStorage.setItem('lom-persona', safe); } catch {}
  document.dispatchEvent(new CustomEvent('lom-persona-change', { detail: { persona: safe } }));
  return safe;
}

export function getReaderStats() {
  let chCount = 0, bmCount = 0, noteCount = 0, rxCount = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('lom-pos-')) chCount += Object.keys(JSON.parse(localStorage.getItem(k) || '{}')).length;
      else if (k.startsWith('lom-bm-')) bmCount += (JSON.parse(localStorage.getItem(k) || '[]')).length;
      else if (k.startsWith('lom-notes-')) {
        const obj = JSON.parse(localStorage.getItem(k) || '{}');
        noteCount += Array.isArray(obj) ? obj.length : Object.values(obj).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
      } else if (k.startsWith('lom-rx-')) {
        const rx = JSON.parse(localStorage.getItem(k) || '{}');
        rxCount += Object.values(rx).filter(Boolean).length;
      }
    }
  } catch {}
  return { chCount, bmCount, noteCount, rxCount };
}

const LEVEL_TITLES = [
  'Wanderer', 'Scribe', 'Lorekeeper', 'Seer', 'Archivist', 'Ascendant', 'Mythic'
];

export function getReaderLevel() {
  const st = getReaderStats();
  const xp = st.chCount * 25 + st.bmCount * 10 + st.noteCount * 15 + st.rxCount * 5;
  const level = Math.floor(xp / 100) + 1;
  const intoLevel = xp % 100;
  const title = LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, level - 1)];
  return { ...st, xp, level, title, intoLevel, nextXp: 100, pct: intoLevel };
}
