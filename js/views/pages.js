// Static / Interactive Guide Views: Start Here (World Matcher), About, Rights.

import { getLibrary } from '../state.js';
import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { newsletterHtml, mountNewsletter } from '../community.js';

const MOODS = [
  {
    id: 'quick',
    title: 'Short & Razor-Sharp',
    desc: 'A fast 5-chapter dark fantasy opening on an altar with a blood-drinking rose.',
    book: 'killerpetals'
  },
  {
    id: 'system',
    title: 'Analytical System & Mystery',
    desc: 'A reincarnated exam-taker editing broken rules inside a cosmos under review.',
    book: 'chronicles'
  },
  {
    id: 'duel',
    title: 'Dual Heirs & Tactical Fate',
    desc: 'Two rival prodigies—one seizing power by force, one collecting the world’s debts.',
    book: 'atth'
  },
  {
    id: 'quiet',
    title: 'Quiet Literary Grief (2034)',
    desc: 'Premise & character notes for a near-future story about silence and an unopened letter.',
    book: 'alettertogod'
  }
];

export async function renderStart() {
  const lib = await getLibrary();
  setWorldTheme('site');
  highlightRail('start');
  setBreadcrumbs([{ label: 'Land of Myths', href: '#/' }, { label: 'Start Here' }]);
  document.title = 'Start Here — Land of Myths';

  // Ordered fewest published chapters first (matching v1 editorial intent)
  const ordered = [
    lib.books.find(b => b.key === 'killerpetals'),
    lib.books.find(b => b.key === 'atth'),
    lib.books.find(b => b.key === 'chronicles'),
    lib.books.find(b => b.key === 'alettertogod')
  ].filter(Boolean);

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="wrap" style="padding-top:34px;padding-bottom:54px">
      <div class="eyebrow">Start Here</div>
      <h1 class="display">Four worlds.<br>Pick <em>one door</em>.</h1>
      <p class="lede">They do not connect. Nothing here needs another book to make sense, so any of them is a safe first read. Choose by mood below, or start with the shortest commitment first.</p>

      <div class="matcher-grid" id="moodMatcher">
        ${MOODS.map(m => `
          <button type="button" class="matcher-card" data-mood-book="${m.book}">
            <strong>${esc(m.title)}</strong>
            <span>${esc(m.desc)}</span>
          </button>
        `).join('')}
      </div>

      <div class="panel" id="moodResult" hidden style="padding:20px 24px;margin-bottom:28px"></div>

      <div class="sec-head" style="margin-top:16px">
        <h2>Recommended Order (Shortest First)</h2>
        <span class="count">Find out if you like the voice</span>
      </div>

      <div style="display:grid;gap:12px">
        ${ordered.map((b, i) => {
          const firstCh = b.chapters.length ? b.chapters[0].n : null;
          const href = firstCh !== null ? `#/read/${b.key}/${firstCh}` : `#/book/${b.key}`;
          return `
            <a class="panel" href="${href}" style="padding:18px 22px;display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;border-left:3px solid ${esc(b.accent)}">
              <div style="max-width:68ch">
                <div style="font-size:.72rem;text-transform:uppercase;letter-spacing:.14em;color:${esc(b.accent)}">Door ${i + 1} · ${b.chaptersCount ? `${b.chaptersCount} chapters` : 'In preparation'}</div>
                <strong style="font-family:var(--font-serif);font-size:1.28rem;font-weight:400;color:var(--fg)">${esc(b.title)}</strong>
                <p style="margin:6px 0 0;font-size:.86rem;color:var(--ink-2)">${esc(b.blurb)}</p>
              </div>
              <span class="btn-sm primary">${firstCh !== null ? 'Begin Reading →' : 'View Premise →'}</span>
            </a>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const resultBox = document.getElementById('moodResult');
  document.getElementById('moodMatcher')?.addEventListener('click', e => {
    const card = e.target.closest('[data-mood-book]');
    if (!card) return;
    const key = card.getAttribute('data-mood-book');
    const b = lib.books.find(x => x.key === key);
    if (!b) return;
    document.querySelectorAll('#moodMatcher .matcher-card').forEach(c => c.classList.toggle('on', c === card));
    setWorldTheme(b.key);
    const firstCh = b.chapters.length ? b.chapters[0].n : null;
    resultBox.hidden = false;
    resultBox.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap">
        <div>
          <div class="eyebrow" style="margin-bottom:4px">Recommended Door</div>
          <strong style="font-family:var(--font-serif);font-size:1.35rem;font-weight:400">${esc(b.title)}</strong>
          <p style="margin:6px 0 0;font-size:.88rem;color:var(--ink-2);max-width:60ch">${esc(b.vibe)}</p>
        </div>
        <div style="display:flex;gap:10px">
          <a class="btn ghost" href="#/book/${b.key}">Overview</a>
          <a class="btn primary" href="${firstCh !== null ? `#/read/${b.key}/${firstCh}` : `#/lore/${b.key}`}">
            ${firstCh !== null ? `Open Chapter ${firstCh === 0 ? 'Prologue' : firstCh} →` : 'Explore Lore →'}
          </a>
        </div>
      </div>
    `;
  });
}

export async function renderAbout() {
  const lib = await getLibrary();
  setWorldTheme('site');
  highlightRail('about');
  setBreadcrumbs([{ label: 'Land of Myths', href: '#/' }, { label: 'About' }]);
  document.title = 'About — Land of Myths';

  document.getElementById('appMain').innerHTML = `
    <div class="wrap" style="padding-top:34px;padding-bottom:54px">
      <div class="eyebrow">About</div>
      <h1 class="display">Sarvagya <em>Sitara</em></h1>
      <p class="lede" style="margin-bottom:28px">Writing four serials that share nothing but a question: what does a person become when a system hands them power they did not earn?</p>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px;align-items:start">
        <div class="panel" style="padding:24px 28px">
          <h2 style="font-family:var(--font-serif);font-weight:400;margin-top:0">The Work</h2>
          <p style="color:var(--ink-2)">Four serials, each with its own cosmology. They are deliberately kept apart — no shared universe, no crossover, no reading order beyond what you feel like today. A power system in one book is not a rule in another.</p>
          <p style="color:var(--ink-2)">Everything here is published as it is written. Each book is written beside its own master bible — the private vault where names, dates, and rules are kept straight. The public Codex entries here are drawn from those bibles, filtered to avoid spoiling unrevealed twists.</p>
          <h3>Elsewhere</h3>
          <p><a href="${esc(lib.site.discordUrl)}" target="_blank" rel="noopener noreferrer">◈ Nakshatra on Discord</a> · <a href="https://www.linkedin.com/in/sohham-sarswat-b24707327/" target="_blank" rel="noopener noreferrer">in Author on LinkedIn</a> · <a href="feed.xml" target="_blank" rel="noopener">RSS / Atom Feed</a></p>
        </div>

        <aside class="panel" style="padding:24px 26px">
          <div class="eyebrow">The Four Worlds</div>
          <ul style="padding-left:18px;color:var(--ink-2);line-height:1.85">
            ${lib.books.map(b => `<li><strong>${esc(b.short)}</strong> — ${b.chaptersCount ? `${b.chaptersCount} chapters (${b.words.toLocaleString()} words)` : 'in preparation'}</li>`).join('')}
          </ul>
          <hr style="border:0;border-top:1px solid var(--line-soft);margin:18px 0">
          <div class="eyebrow">Follow Along</div>
          <p style="font-size:.86rem;color:var(--dim);margin:0">There is nothing to buy. Use the <a href="feed.xml" target="_blank" rel="noopener">Atom feed</a> in any RSS reader, connect on <a href="https://www.linkedin.com/in/sohham-sarswat-b24707327/" target="_blank" rel="noopener noreferrer">LinkedIn</a>, or join <a href="${esc(lib.site.discordUrl)}" target="_blank" rel="noopener noreferrer">Discord</a> to discuss theories.</p>
        </aside>
      </div>
      ${newsletterHtml('all', 'Subscribe to New Chapter Dispatches')}
    </div>
  `;
  mountNewsletter();
}

export async function renderRights() {
  setWorldTheme('site');
  highlightRail('rights');
  setBreadcrumbs([{ label: 'Land of Myths', href: '#/' }, { label: 'Rights & Permissions' }]);
  document.title = 'Rights & Permissions — Land of Myths';

  document.getElementById('appMain').innerHTML = `
    <div class="wrap" style="padding-top:34px;padding-bottom:54px">
      <div class="eyebrow">Rights</div>
      <h1 class="display">What is <em>mine</em></h1>
      <p class="lede" style="margin-bottom:28px">Everything on this site — the text, the art, and the peacock-feather sigil — is original work. Here is what that means in practice, including what you are welcome to do without asking.</p>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px;align-items:start">
        <div class="panel" style="padding:24px 28px;color:var(--ink-2)">
          <h3 style="margin-top:0;color:var(--fg)">Ownership</h3>
          <p>Copyright in all text, artwork, and design on this site is held by <strong>Sarvagya Sitara</strong> under the Copyright Act, 1957 (India).</p>
          <p>The <strong>peacock-feather sigil</strong> that marks this site is an original drawing and the identifying mark of this body of work. It is not clip art, not stock, and not available for reuse as a logo, avatar, watermark, or brand.</p>
          <h3 style="color:var(--fg)">What you may do — no permission needed</h3>
          <p>Read. Link to any page. Quote a short passage with attribution. Review, recommend, or criticise. Make fan art or fan fiction for personal enjoyment and share it freely — just do not sell it or claim it as canon.</p>
          <h3 style="color:var(--fg)">What is reserved</h3>
          <p>Republishing chapters or substantial portions elsewhere, selling or licensing the work, training AI/ML models on the prose or art, or using the sigil or book titles to promote unrelated projects. For translations or audiobooks, ask first.</p>
        </div>

        <aside class="panel" style="padding:24px 26px">
          <div class="eyebrow">The Short Version</div>
          <p><strong>Read it, quote it, link it, draw it — go ahead.</strong></p>
          <p style="color:var(--dim)"><strong>Do not repost it, sell it, or use the sigil as your own mark.</strong></p>
          <p style="font-size:.86rem;color:var(--dim)">Spotted an unauthorised copy? Reach out on <a href="https://discord.gg/XD4VFunFCz" target="_blank" rel="noopener noreferrer">Discord</a>.</p>
        </aside>
      </div>
    </div>
  `;
}
