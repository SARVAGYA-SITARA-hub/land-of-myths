// Shared UI utilities: escaping, toasts, Command Palette, Lore Peek, and Lightbox.

import { getLibrary, getSearchIndex } from './state.js';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function toast(msg) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

// ==========================================================================
// Command Palette (/ or Ctrl+K)
// ==========================================================================
let cmdFilter = 'all';
let cmdSelIdx = 0;
let cmdMatches = [];

const QUICK_ACTIONS = [
  { t: 'Library Home', k: 'Action · View', r: '#/', s: 'Return to the main four-world sanctuary' },
  { t: 'Start Here — Door Matcher', k: 'Action · Guide', r: '#/start', s: 'Interactive guide to pick your first novel' },
  { t: 'World Atlas (Interactive Map)', k: 'Action · Atlas', r: '#/atlas', s: 'Pan and zoom Eldoris & Continent terrain maps' },
  { t: 'Art Atelier', k: 'Action · Gallery', r: '#/gallery', s: 'Inspect character plates and ancient murals' },
  { t: 'Comics — Visual Editions', k: 'Action · Comics', r: '#/comics', s: 'Read comic panels and webtoon strips instead of prose' },
  { t: 'Chronicles Lore Codex', k: 'Action · Codex', r: '#/lore/chronicles', s: 'Explore Arin Valen, Eldoris, Karmic Coins & EDIT' },
  { t: 'Against the Heavens Codex', k: 'Action · Codex', r: '#/lore/atth', s: 'Ajax Wilhelmshire, Zhen Shuri & Dual Nurture' },
  { t: 'Killer Petals Codex', k: 'Action · Codex', r: '#/lore/killerpetals', s: 'Santino, Asherforth & the Rose' },
  { t: 'About Sarvagya Sitara', k: 'Action · Info', r: '#/about', s: 'Author notes & philosophy' },
  { t: 'Rights & Permissions', k: 'Action · Legal', r: '#/rights', s: 'Copyright & fan-work guidelines' }
];

function normSearchText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");
}

function renderCmdResults(q) {
  const listEl = document.getElementById('cmdResults');
  if (!listEl) return;
  const needle = normSearchText(q.trim());

  getSearchIndex().then(index => {
    let pool = [];
    if (cmdFilter === 'all' || cmdFilter === 'action') {
      pool.push(...QUICK_ACTIONS);
    }
    if (cmdFilter !== 'action') {
      for (const item of index) {
        const isChap = item.k.includes('chapter');
        if (cmdFilter === 'chapter' && !isChap) continue;
        if (cmdFilter === 'lore' && isChap) continue;
        pool.push(item);
      }
    }

    if (!needle) {
      cmdMatches = pool.slice(0, 14);
    } else {
      const scored = [];
      for (const item of pool) {
        const tLow = normSearchText(item.t);
        const sLow = normSearchText(item.s);
        const kLow = normSearchText(item.k);
        let score = 0;
        if (tLow.startsWith(needle)) score += 100;
        else if (tLow.includes(needle)) score += 60;
        if (kLow.includes(needle)) score += 20;
        const idx = sLow.indexOf(needle);
        if (idx >= 0) score += 25;
        if (score > 0) {
          let snip = item.s || '';
          if (idx >= 0 && snip.length > 120) {
            const start = Math.max(0, idx - 35);
            snip = (start > 0 ? '…' : '') + snip.slice(start, start + 130) + '…';
          }
          scored.push({ item, score, snip });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      cmdMatches = scored.slice(0, 24).map(x => ({ ...x.item, s: x.snip }));
    }

    cmdSelIdx = 0;
    if (!cmdMatches.length) {
      listEl.innerHTML = '<div style="padding:20px;text-align:center;color:var(--dim)">No matching chapters, lore entries, or actions.</div>';
      return;
    }

    listEl.innerHTML = cmdMatches.map((m, i) => `
      <button type="button" class="cmd-item${i === 0 ? ' sel' : ''}" data-cmd-idx="${i}">
        <span class="ci-kind">${esc(m.k)}</span>
        <span class="ci-body">
          <div class="ci-title">${esc(m.t)}</div>
          <div class="ci-snip">${esc((m.s || '').slice(0, 140))}</div>
        </span>
      </button>
    `).join('');
  }).catch(() => {
    listEl.innerHTML = '<div style="padding:20px;color:var(--dim)">Could not load search index.</div>';
  });
}

export function openCommandPalette(initialQuery = '') {
  const modal = document.getElementById('cmdModal');
  const input = document.getElementById('cmdInput');
  if (!modal || !input) return;
  modal.hidden = false;
  input.value = initialQuery;
  renderCmdResults(initialQuery);
  setTimeout(() => input.focus(), 20);
}

export function closeCommandPalette() {
  const modal = document.getElementById('cmdModal');
  if (modal) modal.hidden = true;
}

export function initCommandPalette() {
  const modal = document.getElementById('cmdModal');
  const input = document.getElementById('cmdInput');
  const listEl = document.getElementById('cmdResults');
  if (!modal || !input || !listEl) return;

  document.querySelectorAll('[data-cmd-close]').forEach(el => el.addEventListener('click', closeCommandPalette));
  document.getElementById('openCmdRail')?.addEventListener('click', () => openCommandPalette());
  document.getElementById('openCmdTop')?.addEventListener('click', () => openCommandPalette());

  document.getElementById('cmdFilters')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-cmd-filter]');
    if (!btn) return;
    cmdFilter = btn.getAttribute('data-cmd-filter');
    document.querySelectorAll('#cmdFilters button').forEach(b => b.classList.toggle('on', b === btn));
    renderCmdResults(input.value);
  });

  input.addEventListener('input', () => renderCmdResults(input.value));

  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeCommandPalette(); return; }
    if (!cmdMatches.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      cmdSelIdx = (cmdSelIdx + 1) % cmdMatches.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      cmdSelIdx = (cmdSelIdx - 1 + cmdMatches.length) % cmdMatches.length;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = cmdMatches[cmdSelIdx];
      if (target) {
        closeCommandPalette();
        location.hash = target.r;
      }
      return;
    } else {
      return;
    }
    listEl.querySelectorAll('.cmd-item').forEach((el, idx) => {
      el.classList.toggle('sel', idx === cmdSelIdx);
      if (idx === cmdSelIdx) el.scrollIntoView({ block: 'nearest' });
    });
  });

  listEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-cmd-idx]');
    if (!btn) return;
    const target = cmdMatches[Number(btn.getAttribute('data-cmd-idx'))];
    if (target) {
      closeCommandPalette();
      location.hash = target.r;
    }
  });
}

// ==========================================================================
// Inline Lore Peek Popover (on glossary .gl links in chapters)
// ==========================================================================
export async function showLorePeek(bookKey, slug, anchorEl) {
  const peek = document.getElementById('lorePeek');
  if (!peek) return;
  const lib = await getLibrary();
  const book = lib.books.find(b => b.key === bookKey);
  const entry = book?.lore.find(l => l.slug === slug);
  if (!book || !entry) {
    location.hash = `#/lore/${bookKey}/${slug}`;
    return;
  }

  document.getElementById('lpWorld').textContent = `${book.short} · ${entry.section}`;
  const statusEl = document.getElementById('lpStatus');
  statusEl.textContent = entry.status || 'note';
  statusEl.className = `badge ${entry.status || ''}`;
  document.getElementById('lpTitle').textContent = entry.title;
  document.getElementById('lpSummary').textContent = entry.summary || 'Open codex entry to read full notes.';
  document.getElementById('lpMeta').textContent = entry.revealedIn
    ? `First revealed in Chapter ${entry.revealedIn} · Appears in ${entry.appearsIn.length} chapter(s)`
    : `${entry.words} words`;
  document.getElementById('lpOpenFull').href = `#/lore/${bookKey}/${slug}`;

  peek.hidden = false;
  const rect = anchorEl.getBoundingClientRect();
  const top = Math.min(window.innerHeight - peek.offsetHeight - 16, Math.max(16, rect.bottom + 8));
  const left = Math.min(window.innerWidth - peek.offsetWidth - 16, Math.max(16, rect.left));
  peek.style.top = `${top}px`;
  peek.style.left = `${left}px`;
}

export function hideLorePeek() {
  const peek = document.getElementById('lorePeek');
  if (peek) peek.hidden = true;
}

export function initLorePeek() {
  document.getElementById('lpClose')?.addEventListener('click', hideLorePeek);
  document.getElementById('lpOpenFull')?.addEventListener('click', hideLorePeek);
  document.addEventListener('click', e => {
    const peek = document.getElementById('lorePeek');
    if (peek && !peek.hidden && !peek.contains(e.target) && !e.target.closest('a.gl')) {
      hideLorePeek();
    }
  });
}

// ==========================================================================
// Cinematic Lightbox
// ==========================================================================
let lbItems = [];
let lbIdx = 0;

function renderLightbox() {
  const box = document.getElementById('lightbox');
  const img = document.getElementById('lbImg');
  const text = document.getElementById('lbText');
  const meta = document.getElementById('lbMeta');
  const item = lbItems[lbIdx];
  if (!box || !item) return;
  img.src = item.src;
  img.alt = item.alt || item.caption || '';
  text.textContent = item.caption || '';
  meta.textContent = `${item.bookTitle || ''} · ${lbIdx + 1} / ${lbItems.length}`;
  document.getElementById('lbPrev').hidden = lbItems.length < 2;
  document.getElementById('lbNext').hidden = lbItems.length < 2;
}

export function openLightbox(items, startIndex = 0) {
  lbItems = items;
  lbIdx = startIndex;
  const box = document.getElementById('lightbox');
  if (!box) return;
  box.hidden = false;
  renderLightbox();
}

export function initLightbox() {
  const box = document.getElementById('lightbox');
  if (!box) return;
  document.getElementById('lbClose')?.addEventListener('click', () => { box.hidden = true; });
  document.getElementById('lbPrev')?.addEventListener('click', () => {
    lbIdx = (lbIdx - 1 + lbItems.length) % lbItems.length;
    renderLightbox();
  });
  document.getElementById('lbNext')?.addEventListener('click', () => {
    lbIdx = (lbIdx + 1) % lbItems.length;
    renderLightbox();
  });
  box.addEventListener('click', e => {
    if (e.target === box) box.hidden = true;
  });
  document.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') box.hidden = true;
    if (e.key === 'ArrowLeft' && lbItems.length > 1) { lbIdx = (lbIdx - 1 + lbItems.length) % lbItems.length; renderLightbox(); }
    if (e.key === 'ArrowRight' && lbItems.length > 1) { lbIdx = (lbIdx + 1) % lbItems.length; renderLightbox(); }
  });
}
