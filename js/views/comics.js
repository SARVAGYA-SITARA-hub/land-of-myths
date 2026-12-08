// Visual Comics & Webtoon Reader — Hub (#/comics) & Episode Reader (#/comics/:bookKey/:epNum).

import { getLibrary, getComicEpisodes } from '../state.js';
import { esc, openLightbox } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail, registerRouteCleanup } from '../router.js';
import { commentsHtml, mountComments } from '../community.js';

export async function renderComics(filterBook = 'all') {
  const [lib, episodes] = await Promise.all([getLibrary(), getComicEpisodes()]);
  let active = filterBook || 'all';

  setWorldTheme(active === 'all' || active === 'standalone' ? 'site' : active);
  highlightRail('comics');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'Comics' }
  ]);
  document.title = 'Comics — Land of Myths';

  const books = lib.books || [];
  const bookMap = new Map(books.map(b => [b.key, b]));
  const hasStandalone = episodes.some(ep => !bookMap.has(ep.book_key));

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="wrap" style="padding-top:32px;padding-bottom:54px">
      <div class="eyebrow">Visual Editions &amp; Webtoon Strips</div>
      <h1 class="display" style="font-size:clamp(1.9rem,3.6vw,2.8rem);margin-bottom:8px">Comics</h1>
      <p class="lede" style="margin-bottom:20px">Prefer panels over prose? Explore visual adaptations and standalone comic episodes across the worlds of Sarvagya Sitara.</p>

      <div class="book-tabs" id="comicTabs" style="margin-bottom:22px">
        <button type="button" class="book-tab${active === 'all' ? ' on' : ''}" data-cbook="all">All Episodes (${episodes.length})</button>
        ${books.map(b => {
          const cnt = episodes.filter(e => e.book_key === b.key).length;
          return `
            <button type="button" class="book-tab${active === b.key ? ' on' : ''}" data-cbook="${esc(b.key)}">
              ${esc(b.short)} (${cnt})
            </button>
          `;
        }).join('')}
        ${hasStandalone ? `<button type="button" class="book-tab${active === 'standalone' ? ' on' : ''}" data-cbook="standalone">Standalone (${episodes.filter(e => !bookMap.has(e.book_key)).length})</button>` : ''}
      </div>

      <div class="comic-grid" id="comicGrid"></div>
    </div>
  `;

  const grid = document.getElementById('comicGrid');

  function renderGrid() {
    const shown = active === 'all'
      ? episodes
      : active === 'standalone'
        ? episodes.filter(e => !bookMap.has(e.book_key))
        : episodes.filter(e => e.book_key === active);

    if (!shown.length) {
      grid.innerHTML = `
        <div class="panel" style="grid-column:1/-1;padding:28px;color:var(--dim)">
          <strong style="color:var(--fg);display:block;margin-bottom:6px">No comic episodes posted here yet</strong>
          <span>New visual episodes are in the works. You can still explore the prose chapters or check back soon.</span>
          <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
            <a class="btn-sm ghost" href="#/">Back to Library</a>
            <a class="btn-sm ghost" href="#/admin">Post Episode (Author Desk) →</a>
          </div>
        </div>
      `;
      return;
    }

    grid.innerHTML = shown.map(ep => {
      const pages = Array.isArray(ep.pages) ? ep.pages : [];
      const cover = pages[0]?.url || bookMap.get(ep.book_key)?.coverThumb || bookMap.get(ep.book_key)?.cover || '';
      const worldTitle = bookMap.get(ep.book_key)?.short || 'Standalone Comic';
      return `
        <article class="panel comic-card">
          <a class="comic-card-cover" href="#/comics/${esc(ep.book_key)}/${ep.episode_num}">
            ${cover
              ? `<img src="${esc(cover)}" alt="${esc(ep.title)}" loading="lazy">`
              : `<div class="comic-card-empty">No pages</div>`}
            <span class="comic-ep-badge">Ep. ${ep.episode_num}</span>
          </a>
          <div class="comic-card-body">
            <div class="wc-sub">${esc(worldTitle)} · ${pages.length} page${pages.length === 1 ? '' : 's'}</div>
            <h3 class="comic-card-title">
              <a href="#/comics/${esc(ep.book_key)}/${ep.episode_num}">${esc(ep.title)}</a>
            </h3>
            ${ep.summary ? `<p class="comic-card-sum">${esc(ep.summary)}</p>` : ''}
            <div class="comic-card-foot">
              <a class="btn-sm primary" href="#/comics/${esc(ep.book_key)}/${ep.episode_num}">Read Comic →</a>
              ${bookMap.has(ep.book_key)
                ? `<a class="btn-sm ghost" href="#/book/${esc(ep.book_key)}">Novel</a>`
                : ''}
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  renderGrid();

  document.getElementById('comicTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-cbook]');
    if (!btn) return;
    active = btn.getAttribute('data-cbook');
    setWorldTheme(active === 'all' || active === 'standalone' ? 'site' : active);
    document.querySelectorAll('#comicTabs button').forEach(b => b.classList.toggle('on', b === btn));
    renderGrid();
  });
}

export async function renderComicReader(bookKey, epParam) {
  const epNum = Number(epParam);
  const [lib, bookEps] = await Promise.all([getLibrary(), getComicEpisodes(bookKey)]);
  const idx = bookEps.findIndex(e => Number(e.episode_num) === epNum);
  if (idx < 0) {
    location.hash = '#/comics';
    return;
  }

  const ep = bookEps[idx];
  const prevEp = idx > 0 ? bookEps[idx - 1] : null;
  const nextEp = idx < bookEps.length - 1 ? bookEps[idx + 1] : null;
  const bookMeta = (lib.books || []).find(b => b.key === bookKey);
  const worldLabel = bookMeta?.short || 'Standalone Comic';
  const pages = Array.isArray(ep.pages) ? ep.pages : [];

  setWorldTheme(bookMeta ? bookKey : 'site');
  highlightRail('comics');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'Comics', href: '#/comics' },
    { label: `${worldLabel} · Ep. ${ep.episode_num}` }
  ]);
  document.title = `Ep. ${ep.episode_num}: ${ep.title} — Comics · Land of Myths`;

  let mode = 'strip'; // 'strip' | 'page'
  let pageIdx = 0;

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="reader-shell">
      <div class="reader-toolbar">
        <div class="rt-group">
          <a class="rt-btn" href="#/comics">← All Comics</a>
          ${bookMeta ? `<a class="rt-btn" href="#/book/${esc(bookKey)}">Read Novel</a>` : ''}
          <span class="read-meta-pill">${pages.length} page${pages.length === 1 ? '' : 's'}</span>
        </div>
        <div class="rt-group">
          <div class="seg" id="comicModeSeg" role="group" aria-label="Comic reading mode">
            <button type="button" data-cmode="strip" class="on">Vertical Strip</button>
            <button type="button" data-cmode="page">Single Page</button>
          </div>
        </div>
      </div>

      <header class="comic-reader-head">
        <div class="chead-kicker">${esc(worldLabel)} · Episode ${ep.episode_num}</div>
        <h1 class="display" style="font-size:clamp(1.7rem,3.2vw,2.4rem);margin:6px 0 8px">${esc(ep.title)}</h1>
        ${ep.summary ? `<p style="color:var(--dim);max-width:60ch;margin:0 auto">${esc(ep.summary)}</p>` : ''}
      </header>

      <div class="comic-stage" id="comicStage"></div>

      <div class="comic-pager" id="comicPager" hidden>
        <button type="button" class="btn-sm ghost" id="comicPrevPg">← Prev Page</button>
        <span id="comicPgLbl" style="font-size:.86rem;color:var(--dim)"></span>
        <button type="button" class="btn-sm primary" id="comicNextPg">Next Page →</button>
      </div>

      <nav class="chend" aria-label="Episode navigation" style="margin-top:28px">
        <div class="chend-top">
          ${prevEp
            ? `<a class="chend-card" href="#/comics/${esc(bookKey)}/${prevEp.episode_num}">
                 <span class="chend-lb">← Previous Episode</span>
                 <span class="chend-ttl">Ep. ${prevEp.episode_num}: ${esc(prevEp.title)}</span>
               </a>`
            : `<div class="chend-card disabled">
                 <span class="chend-lb">Beginning</span>
                 <span class="chend-ttl">First comic episode</span>
               </div>`}
          ${nextEp
            ? `<a class="chend-card next" href="#/comics/${esc(bookKey)}/${nextEp.episode_num}">
                 <span class="chend-lb">Next Episode →</span>
                 <span class="chend-ttl">Ep. ${nextEp.episode_num}: ${esc(nextEp.title)}</span>
               </a>`
            : `<a class="chend-card next" href="#/comics">
                 <span class="chend-lb">You are up to date</span>
                 <span class="chend-ttl">Back to Comics Hub</span>
               </a>`}
        </div>
      </nav>

      ${commentsHtml(`comic:${bookKey}:e${ep.episode_num}`, bookKey, 'Episode Discussion')}
    </div>
  `;

  const stage = document.getElementById('comicStage');
  const pager = document.getElementById('comicPager');
  const pgLbl = document.getElementById('comicPgLbl');
  const prevPgBtn = document.getElementById('comicPrevPg');
  const nextPgBtn = document.getElementById('comicNextPg');

  const lightboxPlates = pages.map((p, i) => ({
    src: p.url,
    alt: p.caption || `${ep.title} — Page ${i + 1}`,
    caption: p.caption || `Ep. ${ep.episode_num} · Page ${i + 1}`,
    bookTitle: worldLabel
  }));

  function renderStage() {
    if (!pages.length) {
      stage.innerHTML = '<div class="panel" style="padding:28px;color:var(--dim);text-align:center">No pages uploaded for this episode yet.</div>';
      pager.hidden = true;
      return;
    }

    if (mode === 'strip') {
      pager.hidden = true;
      stage.innerHTML = pages.map((p, i) => `
        <figure class="comic-panel">
          <img src="${esc(p.url)}" alt="${esc(p.caption || `${ep.title} — Page ${i + 1}`)}" data-cidx="${i}" loading="${i < 2 ? 'eager' : 'lazy'}">
          ${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}
        </figure>
      `).join('');
    } else {
      pager.hidden = false;
      const p = pages[pageIdx];
      stage.innerHTML = `
        <figure class="comic-panel comic-panel-single">
          <img src="${esc(p.url)}" alt="${esc(p.caption || `${ep.title} — Page ${pageIdx + 1}`)}" data-cidx="${pageIdx}">
          ${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}
        </figure>
      `;
      pgLbl.textContent = `Page ${pageIdx + 1} of ${pages.length}`;
      prevPgBtn.disabled = pageIdx <= 0;
      nextPgBtn.disabled = pageIdx >= pages.length - 1;
    }
  }

  renderStage();

  stage.addEventListener('click', e => {
    const img = e.target.closest('img[data-cidx]');
    if (!img) return;
    openLightbox(lightboxPlates, Number(img.getAttribute('data-cidx')));
  });

  document.getElementById('comicModeSeg')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-cmode]');
    if (!btn) return;
    mode = btn.getAttribute('data-cmode');
    document.querySelectorAll('#comicModeSeg button').forEach(b => b.classList.toggle('on', b === btn));
    renderStage();
  });

  prevPgBtn?.addEventListener('click', () => {
    if (pageIdx > 0) { pageIdx--; renderStage(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });
  nextPgBtn?.addEventListener('click', () => {
    if (pageIdx < pages.length - 1) { pageIdx++; renderStage(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });

  const onKey = e => {
    if (mode !== 'page' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'ArrowLeft' && pageIdx > 0) {
      pageIdx--; renderStage(); window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (e.key === 'ArrowRight' && pageIdx < pages.length - 1) {
      pageIdx++; renderStage(); window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  document.addEventListener('keydown', onKey);
  registerRouteCleanup(() => document.removeEventListener('keydown', onKey));

  mountComments();
}
