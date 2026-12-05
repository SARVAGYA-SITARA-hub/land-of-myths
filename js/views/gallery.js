// Interactive Art Atelier — Filter by World & Inspect in Cinematic Lightbox.

import { getLibrary } from '../state.js';
import { esc, openLightbox } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';

export async function renderGallery(filterBook = 'all') {
  const lib = await getLibrary();
  let active = filterBook || 'all';

  setWorldTheme(active === 'all' ? 'site' : active);
  highlightRail('gallery');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'Art Atelier' }
  ]);
  document.title = 'Art Atelier — Land of Myths';

  const allPlates = lib.books.flatMap(b => b.plates || []);

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="wrap" style="padding-top:32px;padding-bottom:54px">
      <div class="eyebrow">Plates, Portraits &amp; Murals</div>
      <h1 class="display" style="font-size:clamp(1.9rem,3.6vw,2.8rem);margin-bottom:8px">Art Atelier</h1>
      <p class="lede" style="margin-bottom:20px">Each novel keeps its own visual archive. Four worlds, four casts — never mixed. Click any plate for the full-screen viewer.</p>

      <div class="book-tabs" id="galTabs" style="margin-bottom:22px">
        <button type="button" class="book-tab${active === 'all' ? ' on' : ''}" data-gbook="all">All Plates (${allPlates.length})</button>
        ${lib.books.map(b => `
          <button type="button" class="book-tab${active === b.key ? ' on' : ''}" data-gbook="${esc(b.key)}">
            ${esc(b.short)} (${(b.plates || []).length})
          </button>
        `).join('')}
      </div>

      <div class="gal-grid" id="galGrid"></div>
    </div>
  `;

  const grid = document.getElementById('galGrid');

  function renderGrid() {
    const shown = active === 'all' ? allPlates : allPlates.filter(p => p.book === active);

    // A book with no plates yet would otherwise render a blank grid that looks broken.
    // Say so plainly and point somewhere useful instead.
    if (!shown.length) {
      const label = active === 'all'
        ? 'The atelier is still being framed.'
        : `${esc((lib.books.find(b => b.key === active) || {}).short || 'This world')} has no plates yet.`;
      grid.innerHTML = `
        <div class="gal-empty">
          <p>${label}</p>
          <p class="dim">Art is added to each novel's <em>Art and Reference</em> folder, never mixed between worlds.</p>
          <a class="btn-sm primary" href="#/library">Browse the library</a>
        </div>`;
      return;
    }

    grid.innerHTML = shown.map((p, idx) => `
      <figure class="gal-card" data-plate-idx="${idx}">
        <img src="${esc(p.src)}" alt="${esc(p.alt || p.caption)}" loading="lazy">
        <figcaption>
          ${esc(p.caption)}
          <small>${esc(p.bookTitle)}</small>
        </figcaption>
      </figure>
    `).join('');

    grid.querySelectorAll('.gal-card').forEach(card => {
      card.addEventListener('click', () => {
        openLightbox(shown, Number(card.getAttribute('data-plate-idx')));
      });
    });
  }

  renderGrid();

  document.getElementById('galTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-gbook]');
    if (!btn) return;
    active = btn.getAttribute('data-gbook');
    setWorldTheme(active === 'all' ? 'site' : active);
    document.querySelectorAll('#galTabs button').forEach(b => b.classList.toggle('on', b === btn));
    renderGrid();
  });
}
