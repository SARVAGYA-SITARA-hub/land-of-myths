// Book Hub View — Cover, Epigraph, Resume Card, Filterable Chapter Matrix, Cast.

import { getLibrary, getBookPositions, getBookmarks, isChapterUnlocked } from '../state.js';
import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { newsletterHtml, mountNewsletter } from '../community.js';

export async function renderBook(bookKey) {
  const lib = await getLibrary();
  const book = lib.books.find(b => b.key === bookKey);
  if (!book) {
    location.hash = '#/';
    return;
  }

  setWorldTheme(book.key);
  highlightRail(`book:${book.key}`);
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: book.short }
  ]);
  document.title = `${book.title} — Land of Myths`;

  const positions = getBookPositions(book.key);
  const bookmarks = getBookmarks(book.key);

  // Find latest read chapter in this book
  let resumeCh = null;
  for (const [ch, pos] of Object.entries(positions)) {
    if (pos && typeof pos.at === 'number' && (!resumeCh || pos.at > resumeCh.at)) {
      resumeCh = { ch: Number(ch), pct: pos.pct || 0, at: pos.at };
    }
  }

  const firstCh = book.chapters.length ? book.chapters[0].n : null;
  const epigraphHtml = book.epigraph ? `
    <div class="epigraph-card" style="margin-top:20px">
      ${book.epigraph.map(line => `<span>${esc(line)}</span>`).join('')}
      ${book.epigraphNote ? `<small style="margin-top:8px;color:var(--dim);font-style:normal">${esc(book.epigraphNote)}</small>` : ''}
    </div>
  ` : '';

  const castHtml = book.cast.length ? `
    <section class="sec">
      <div class="wrap">
        <div class="sec-head">
          <h2>The Cast</h2>
          <span class="count">${book.cast.length} character${book.cast.length === 1 ? '' : 's'}</span>
        </div>
        <div class="cast-grid">
          ${book.cast.map(c => `
            <a class="cast-card" href="#/lore/${esc(book.key)}/${esc(c.slug)}">
              <div class="cast-face">
                ${c.portrait
                  ? `<img src="${esc(c.portrait)}" alt="${esc(c.name)}" loading="lazy">`
                  : `<span class="cast-mono">${esc(c.mono)}</span>`}
              </div>
              <div>
                <div class="cast-name">${esc(c.name)}</div>
                <div class="cast-line">${esc(c.line)}</div>
              </div>
            </a>
          `).join('')}
        </div>
      </div>
    </section>
  ` : '';

  const feedUrl = book.chapters.length ? `feeds/${book.key}.xml` : null;

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <section class="book-hero">
      <div class="wrap book-hero-grid">
        <div class="book-cover-lg">
          <img src="${esc(book.cover)}" alt="${esc(book.title)}">
        </div>
        <div>
          <div class="eyebrow">${esc(book.subtitle)}</div>
          <h1 class="display" style="font-size:clamp(1.9rem,3.6vw,2.9rem)">${esc(book.title)}</h1>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px">
            <span class="badge ${book.status === 'serialising' ? 'serialising' : ''}">${esc(book.status)}</span>
            <span style="font-size:.84rem;color:var(--dim)">By ${esc(lib.site.author)} · ${book.chaptersCount} chapters · ${book.words.toLocaleString()} words</span>
          </div>
          <p class="lede">${esc(book.blurb)}</p>
          ${epigraphHtml}
          <div class="hero-ctas">
            ${firstCh !== null
              ? `<a class="btn primary" href="#/read/${book.key}/${firstCh}">Begin Chapter ${firstCh === 0 ? 'Prologue' : firstCh} →</a>`
              : `<span class="btn ghost" style="opacity:.6;cursor:default">Chapters in preparation</span>`}
            ${resumeCh
              ? `<a class="btn ghost" href="#/read/${book.key}/${resumeCh.ch}">Resume Ch. ${resumeCh.ch} (${resumeCh.pct}%)</a>`
              : ''}
            <a class="btn ghost" href="#/lore/${book.key}">Lore Codex (${book.loreCount})</a>
            ${feedUrl ? `<a class="btn ghost" href="${feedUrl}" target="_blank" rel="noopener">◉ Book RSS</a>` : ''}
          </div>
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="wrap">
        <div class="sec-head">
          <h2>Contents</h2>
          <span class="count">${book.chaptersCount} chapters · ${book.words.toLocaleString()} words</span>
        </div>

        ${book.chapters.length ? `
          <div class="chap-toolbar">
            <input type="search" id="chapFilter" class="chap-filter-input" placeholder="Filter chapters by title or number…">
            <div class="seg" id="chapModeSeg">
              <button type="button" class="on" data-cmode="all">All (${book.chapters.length})</button>
              <button type="button" data-cmode="bm">Bookmarked (${bookmarks.length})</button>
              <button type="button" data-cmode="asc">Order: 1→N</button>
              <button type="button" data-cmode="desc">Latest First</button>
            </div>
          </div>
          <div class="chap-grid" id="chapGrid"></div>
        ` : `<div class="panel" style="padding:24px;color:var(--dim)">No chapters published yet. Explore the cast &amp; setting in the <a href="#/lore/${book.key}">Lore Codex</a>.</div>`}
      </div>
    </section>

    ${castHtml}
    <section class="sec" style="padding-top:10px">
      <div class="wrap">
        ${newsletterHtml(book.key, `Follow ${book.short}`)}
      </div>
    </section>
  `;

  mountNewsletter();

  if (!book.chapters.length) return;

  let onlyBm = false;
  let reverseOrder = false;
  let query = '';

  const grid = document.getElementById('chapGrid');
  function renderChapters() {
    let list = book.chapters.slice();
    if (reverseOrder) list.reverse();
    if (onlyBm) list = list.filter(c => bookmarks.includes(c.n));
    if (query) {
      const q = query.toLowerCase();
      list = list.filter(c => c.title.toLowerCase().includes(q) || String(c.n).includes(q));
    }
    if (!list.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;color:var(--dim);padding:16px">No chapters match this filter.</div>';
      return;
    }
    grid.innerHTML = list.map(c => {
      const pos = positions[c.n];
      const isBm = bookmarks.includes(c.n);
      const isRead = pos && pos.pct > 0;
      const unlocked = isChapterUnlocked(c, book.chapters);
      const advBadge = c.isAdvance
        ? (unlocked ? '<span class="badge proposed" style="margin-left:6px">⚠ Error Early Access</span>' : '<span class="badge unresolved" style="margin-left:6px">🔒 Advance</span>')
        : '';
      return `
        <a class="chap-card${isRead ? ' is-read' : ''}${unlocked ? '' : ' is-locked'}" href="#/read/${book.key}/${c.n}">
          <span class="chap-num">${String(c.n).padStart(2, '0')}</span>
          <div class="chap-info">
            <div class="chap-title">${esc(c.title)}${advBadge}</div>
            <div class="chap-meta">
              <span>${c.words.toLocaleString()} w</span>
              <span>~${c.readMins} min</span>
              ${isRead ? `<span>· ${pos.pct}%</span>` : ''}
            </div>
          </div>
          ${isBm ? '<span class="chap-bm" title="Bookmarked">★</span>' : ''}
        </a>
      `;
    }).join('');
  }

  renderChapters();

  document.getElementById('chapFilter')?.addEventListener('input', e => {
    query = e.target.value.trim();
    renderChapters();
  });

  document.getElementById('chapModeSeg')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-cmode]');
    if (!btn) return;
    const mode = btn.getAttribute('data-cmode');
    if (mode === 'all') onlyBm = false;
    else if (mode === 'bm') onlyBm = true;
    else if (mode === 'asc') reverseOrder = false;
    else if (mode === 'desc') reverseOrder = true;

    document.querySelectorAll('#chapModeSeg button').forEach(b => {
      const m = b.getAttribute('data-cmode');
      b.classList.toggle('on',
        (m === 'all' && !onlyBm) ||
        (m === 'bm' && onlyBm) ||
        (m === 'asc' && !reverseOrder) ||
        (m === 'desc' && reverseOrder)
      );
    });
    renderChapters();
  });
}
