// Central application state, data cache, and persisted reader preferences.

const cache = {
  library: null,
  search: null,
  books: {},
  lore: {}
};

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path} (${res.status})`);
  return res.json();
}

export async function getLibrary() {
  if (!cache.library) cache.library = await fetchJson('data/library.json');
  return cache.library;
}

export async function getSearchIndex() {
  if (!cache.search) cache.search = await fetchJson('data/search.json');
  return cache.search;
}

export async function getBookChapters(bookKey) {
  if (!cache.books[bookKey]) {
    cache.books[bookKey] = await fetchJson(`data/books/${bookKey}.json`);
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
