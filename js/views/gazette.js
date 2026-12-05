// The Mythic Gazette — Interactive Parody Newspaper & Side-Story Dispatch.

import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { commentsHtml, mountComments } from '../community.js';

let gazetteCache = null;

async function getGazette() {
  if (!gazetteCache) {
    const r = await fetch('data/gazette.json');
    if (!r.ok) throw new Error('Could not load gazette');
    gazetteCache = await r.json();
  }
  return gazetteCache;
}

export async function renderGazette(selectedId = '') {
  const data = await getGazette();
  const issues = data.issues || [];
  const active = issues.find(i => i.id === selectedId) || issues[0];
  if (!active) return;

  setWorldTheme(active.book || 'site');
  highlightRail('feed');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'The Mythic Gazette' }
  ]);
  document.title = `${data.title} — ${active.number} · Land of Myths`;

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="wrap gazette-wrap">
      <header class="panel gazette-masthead">
        <div class="gazette-top-meta">
          <span>PARODY DISPATCH &amp; SIDE STORIES</span>
          <span>${esc(active.number)} · ${esc(active.date)}</span>
          <a href="feed.xml" target="_blank" rel="noopener" class="gazette-rss-link" title="Subscribe via Atom / RSS XML">Atom XML ↗</a>
        </div>
        <h1 class="gazette-title">${esc(data.title)}</h1>
        <p class="gazette-tagline">${esc(data.tagline)}</p>

        <div class="gazette-ticker" aria-label="Rumour wire">
          <span class="gazette-ticker-tag">WIRE</span>
          <span class="gazette-ticker-track">${data.ticker.map(t => esc(t)).join(' &nbsp;◆&nbsp; ')}</span>
        </div>

        <nav class="gazette-editions" aria-label="Select newspaper edition">
          ${issues.map(iss => `
            <button type="button" class="gazette-ed-btn${iss.id === active.id ? ' on' : ''}" data-issue-id="${esc(iss.id)}">
              <small>${esc(iss.number)}</small>
              <strong>${esc(iss.bookTitle)}</strong>
            </button>
          `).join('')}
        </nav>
      </header>

      <article class="gazette-sheet panel">
        <div class="gazette-dateline">
          <span>${esc(active.edition)}</span>
          <span>Weather: ${esc(active.weather)}</span>
        </div>

        <div class="gazette-grid">
          <div class="gazette-lead">
            <div class="eyebrow" style="margin-bottom:6px">Front Page Side-Story</div>
            <h2 class="gazette-headline">${esc(active.headline)}</h2>
            <p class="gazette-subhead">${esc(active.subhead)}</p>
            <div class="gazette-byline">${esc(active.byline)}</div>

            <div class="gazette-copy">
              ${active.lead.map((p, idx) => `<p class="${idx === 0 ? 'gazette-drop' : ''}">${esc(p)}</p>`).join('')}
            </div>

            <blockquote class="gazette-quote">${esc(active.pullQuote)}</blockquote>

            <div class="gazette-refs">
              <span class="gazette-refs-lbl">Characters &amp; Lore in this issue:</span>
              <div class="gazette-refs-list">
                ${(active.loreRefs || []).map(ref => `
                  <a class="pill-btn" href="#/lore/${esc(active.book)}/${esc(ref.slug)}">${esc(ref.label)}</a>
                `).join('')}
                <a class="btn-sm primary" href="#/book/${esc(active.book)}">Read ${esc(active.bookTitle)} →</a>
              </div>
            </div>
          </div>

          <aside class="gazette-side" aria-label="Side columns and classifieds">
            ${(active.briefs || []).map(b => `
              <section class="gazette-brief">
                <div class="gazette-kicker">${esc(b.kicker)}</div>
                <h3>${esc(b.title)}</h3>
                <p>${esc(b.body)}</p>
              </section>
            `).join('')}

            <section class="gazette-brief gazette-tipbox">
              <div class="gazette-kicker">Send a Rumour</div>
              <h3>Got a tip for the Gazette?</h3>
              <p>Leave a letter to the editor below — the Dark Shepherd and the Editors read everything (and censor anything too foul).</p>
            </section>
          </aside>
        </div>
      </article>

      ${commentsHtml(`gazette:${active.id}`, active.book, `Letters to the Editor — ${active.number}`)}
    </div>
  `;

  main.querySelectorAll('[data-issue-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextId = btn.getAttribute('data-issue-id');
      if (nextId) renderGazette(nextId);
    });
  });

  mountComments();
}
