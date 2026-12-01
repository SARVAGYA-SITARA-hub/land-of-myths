// Home View — Sanctuary Hero, 3D Interactive Sigil, Four-World Deck, Writing Desk.

import { getLibrary, getMostRecentRead, getBookmarks, getBookPositions, getPersonaPref } from '../state.js';
import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { newsletterHtml, mountNewsletter } from '../community.js';

export async function renderHome() {
  const lib = await getLibrary();
  const main = document.getElementById('appMain');

  setWorldTheme('site');
  highlightRail('home');
  setBreadcrumbs([{ label: 'Land of Myths' }]);
  document.title = `${lib.site.title} — ${lib.site.tagline}`;

  const mainBooks = lib.books.filter(b => !b.isFranchise);
  const franchiseBook = lib.books.find(b => b.isFranchise);
  const recent = getMostRecentRead(lib);
  const maxWords = Math.max(...mainBooks.map(b => b.words), 1);

  const resumeHtml = recent ? `
    <div class="panel resume-banner">
      <div class="resume-info">
        <div class="eyebrow" style="margin-bottom:4px">Continue Reading</div>
        <strong>${esc(recent.book.short)} — Chapter ${recent.ch}</strong>
        <span>Saved at ${recent.pct}% through the chapter</span>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn primary" href="#/read/${recent.book.key}/${recent.ch}">Resume Chapter ${recent.ch} →</a>
        <a class="btn ghost" href="#/book/${recent.book.key}">Book Contents</a>
      </div>
    </div>
  ` : '';

  const isSeer = getPersonaPref() === 'seer';
  const cardsHtml = mainBooks.map(b => {
    const bms = getBookmarks(b.key).length;
    const readCount = isSeer ? Object.keys(getBookPositions(b.key)).length : 0;
    const readPct = isSeer && b.chaptersCount ? Math.round((readCount / b.chaptersCount) * 100) : 0;
    const seerTag = isSeer && b.chaptersCount ? ` · 👁 ${readPct}%` : '';
    const firstCh = b.chapters.length ? b.chapters[0].n : null;
    const readLink = firstCh !== null ? `#/read/${b.key}/${firstCh}` : `#/book/${b.key}`;
    return `
      <article class="world-card" data-hover-world="${esc(b.key)}" style="--card-accent:${esc(b.accent)}">
        <a class="wc-cover" href="#/book/${esc(b.key)}">
          <img src="${esc(b.coverThumb || b.cover)}" alt="${esc(b.title)}" loading="lazy">
        </a>
        <div class="wc-body">
          <div class="wc-sub">${esc(b.subtitle)}</div>
          <h3 class="wc-title">
            <a href="#/book/${esc(b.key)}" style="color:var(--fg)">${esc(b.title)}</a>
            <span class="badge ${b.status === 'serialising' ? 'serialising' : ''}">${esc(b.status)}</span>
          </h3>
          <p class="wc-blurb">${esc(b.blurb)}</p>
          <div class="wc-tags">
            ${(b.moodTags || []).slice(0, 3).map(t => `<span class="wc-tag">${esc(t)}</span>`).join('')}
          </div>
          <div class="wc-foot">
            <span>${b.chaptersCount} ch · ${b.words.toLocaleString()} w · ${b.loreCount} lore${bms ? ` · ★ ${bms}` : ''}${seerTag}</span>
            <div class="wc-actions">
              <a class="btn-sm ghost" href="#/lore/${esc(b.key)}">Codex</a>
              <a class="btn-sm primary" href="${readLink}">${firstCh !== null ? 'Read' : 'Explore'}</a>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');

  const deskHtml = mainBooks.map(b => {
    const pct = (b.words / maxWords * 100).toFixed(1);
    const latest = b.chapters.length ? b.chapters[b.chapters.length - 1] : null;
    const latestHref = latest ? `#/read/${b.key}/${latest.n}` : `#/book/${b.key}`;
    return `
      <a class="desk-row" href="${latestHref}" style="--row-accent:${esc(b.accent)}">
        <div class="desk-row-top">
          <span class="desk-row-name">${esc(b.short)}</span>
          <span class="desk-row-stat">${b.words.toLocaleString()} words</span>
          <span class="desk-row-ch">${b.chaptersCount} chapters</span>
        </div>
        <div class="desk-track"><i style="width:${pct}%"></i></div>
        <div class="desk-row-foot">
          <span>${latest ? `Latest: Ch ${latest.n} — ${esc(latest.title)} (${esc(b.lastUpdatedLabel)})` : 'In preparation'}</span>
          <span>${esc(b.status)}</span>
        </div>
      </a>
    `;
  }).join('');

  main.innerHTML = `
    <section class="hero-sanctuary">
      <div class="wrap hero-grid">
        <div>
          <div class="eyebrow">${esc(lib.site.tagline)}</div>
          <h1 class="display">Every world begins<br>as a <em>stack of notes</em>.</h1>
          <div class="epigraph-card">
            ${lib.site.epigraph.map(line => `<span>${esc(line)}</span>`).join('')}
          </div>
          <p class="lede">Four novels, four worlds, four power systems that must never touch.
          Read the chapters as written, inspect spoiler-shielded worldbuilding in the Codex, pan the continent atlas, and join reader discussions.</p>
          <div class="hero-ctas">
            <a class="btn primary" href="#/start">Pick Your First World →</a>
            <a class="btn ghost" href="#/lore/chronicles">Explore Lore Codex</a>
            <a class="btn ghost" href="#/atlas">World Atlas</a>
          </div>
        </div>
        <div class="hero-sigil-wrap">
          <div class="hero-sigil" id="heroSigil" aria-hidden="true">
            <div class="sigil-halo"></div>
            <img class="sigil-bk" src="assets/sigil/sigil-glyph.png" alt="">
            <div class="sigil-ink">
              <span class="sigil-flow"></span>
              <span class="sigil-flow sigil-flow-b"></span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="sec" style="padding-top:10px">
      <div class="wrap">
        ${resumeHtml}
        ${franchiseBook ? `
          <div class="sec-head">
            <h2>Flagship Franchise — Seven Doors</h2>
            <span class="count">Book I: The Child of the Moon · Separate Cosmic Saga</span>
          </div>
          <div class="panel franchise-home-card" style="--card-accent:${esc(franchiseBook.accent)}">
            <a class="wc-cover" href="#/book/${esc(franchiseBook.key)}">
              <img src="${esc(franchiseBook.cover)}" alt="${esc(franchiseBook.title)}" loading="lazy">
            </a>
            <div class="wc-body">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
                <span class="badge serialising">Flagship Franchise</span>
                <span class="wc-sub" style="margin:0">${esc(franchiseBook.subtitle)}</span>
              </div>
              <h3 class="wc-title" style="font-size:1.5rem">
                <a href="#/franchise/sevendoors" style="color:var(--fg)">Seven Doors</a> —
                <a href="#/book/${esc(franchiseBook.key)}" style="color:var(--accent-2)">${esc(franchiseBook.title)}</a>
              </h3>
              <p class="wc-blurb">${esc(franchiseBook.blurb)}</p>
              <div class="wc-tags">
                <span class="wc-tag">Shishya · Linked Axis</span>
                <span class="wc-tag">Sesha · Mountain Shrine</span>
                <span class="wc-tag">Karan · Divine Maya</span>
              </div>
              <div class="wc-foot">
                <span>${franchiseBook.chaptersCount} sample ch · ${franchiseBook.loreCount} lore entries</span>
                <div class="wc-actions">
                  <a class="btn-sm ghost" href="#/franchise/sevendoors">Franchise Hub</a>
                  <a class="btn-sm ghost" href="#/lore/${esc(franchiseBook.key)}">Codex</a>
                  <a class="btn-sm primary" href="#/read/${esc(franchiseBook.key)}/1">Read Sample</a>
                </div>
              </div>
            </div>
          </div>
        ` : ''}
        <div class="sec-head" style="margin-top:28px">
          <h2>Four Separate Worlds</h2>
          <span class="count">${lib.site.totalChapters} chapters · ${lib.site.totalWords.toLocaleString()} words · ${lib.site.totalLore} lore entries</span>
        </div>
        <div class="world-grid">${cardsHtml}</div>
      </div>
    </section>

    <section class="sec">
      <div class="wrap">
        <div class="sec-head">
          <h2>Interactive Archives</h2>
          <span class="count">Explore beyond the prose</span>
        </div>
        <div class="explorer-strip">
          <a class="exp-tile" href="#/lore/chronicles">
            <strong>✦ Spoiler-Shielded Codex</strong>
            <p>Interactive relationship graph, wikilink network, and a chapter progress slider that hides future reveals.</p>
            <span>Open Lore Codex →</span>
          </a>
          <a class="exp-tile" href="#/atlas">
            <strong>⌖ Interactive World Atlas</strong>
            <p>Pan and zoom the Eldoris political map and Continent terrain with clickable region pins.</p>
            <span>Open Atlas →</span>
          </a>
          <a class="exp-tile" href="#/gallery">
            <strong>▣ Art &amp; Mural Atelier</strong>
            <p>Browse character portraits, tarot concepts, and ancient celestial murals in a full-screen viewer.</p>
            <span>Open Gallery →</span>
          </a>
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="wrap">
        <div class="sec-head">
          <h2>The Writing Desk</h2>
          <span class="count">Relative manuscript mass across the four books</span>
        </div>
        <div class="panel desk-panel">${deskHtml}</div>
        ${newsletterHtml('all', 'Follow the Library Dispatch')}
      </div>
    </section>
  `;

  mountNewsletter();

  // Subtle interactive world-shift on card hover + 3D sigil tilt
  const sigil = document.getElementById('heroSigil');
  if (sigil) {
    sigil.parentElement.addEventListener('pointermove', e => {
      const r = sigil.getBoundingClientRect();
      const dx = ((e.clientX - r.left) / r.width - 0.5) * 14;
      const dy = ((e.clientY - r.top) / r.height - 0.5) * -14;
      sigil.style.transform = `rotateY(${dx.toFixed(1)}deg) rotateX(${dy.toFixed(1)}deg)`;
    });
    sigil.parentElement.addEventListener('pointerleave', () => {
      sigil.style.transform = '';
    });
  }

  document.querySelectorAll('[data-hover-world]').forEach(card => {
    card.addEventListener('mouseenter', () => setWorldTheme(card.getAttribute('data-hover-world')));
    card.addEventListener('mouseleave', () => setWorldTheme('site'));
  });
}
