// Flagship Franchise Hub — Seven Doors & Book I: The Child of the Moon.

import { getLibrary } from '../state.js';
import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';

const DOORS = [
  {
    n: 1, name: 'Awakening of the Witness', plane: 'Physical-Vital Plane',
    layer: 'First separation between raw impulse and an observing centre. Pranic control, breath work, and instinctive danger sense.',
    shadow: 'Rigid moralism at this level can breed shame and self-hatred, which are forms of soul-slaying.'
  },
  {
    n: 2, name: 'Integration of Heart & Mind', plane: 'Lower Mental / Manas',
    layer: 'Thoughts and emotions seen as passing forces; empathic motive-sensing and composure under provocation.',
    shadow: 'Over-idealising goodness creates a fragile mask while suppressed anger erupts below.'
  },
  {
    n: 3, name: 'Psychic Flame & Swadharma', plane: 'Emergent Psychic Plane',
    layer: 'Birth of swadharma — a unique inner law forged by sincere oath and chosen duty; early synchronicities.',
    shadow: 'Attachment to "my dharma" or "my purity" inverts into spiritual ego and righteous cruelty.'
  },
  {
    n: 4, name: 'Illumined Mind & World-Lessons', plane: 'Higher Mental Plane',
    layer: 'Ideas arrive as sudden wholes and symbols; long chains of karma and dharma become intelligible.',
    shadow: 'Partial illumination misused feeds pride and creates refined, charismatic manipulators.'
  },
  {
    n: 5, name: 'Overmental God-Worlds', plane: 'Overmental Plane',
    layer: 'Direct contact with archetypal beings (deva and asura); equal witnessing without devotional enslavement.',
    shadow: 'Dazzling "good" powers may subtly enslave while harsh experiences awaken.'
  },
  {
    n: 6, name: 'Supramental Truth-Consciousness', plane: 'Supramental Plane',
    layer: 'Integral knowledge and will — when inner law, perception, and act align, reality bends rather than the bearer.',
    shadow: 'Every oath plants a root into existence; betraying a vow bruises being itself.'
  },
  {
    n: 7, name: 'Beyond the Threshold', plane: 'Apex Realization',
    layer: 'The final Door of the Seven Doors cosmology, standing beyond ordinary divine and demonic hierarchies.',
    shadow: 'Even gods are functionaries of a higher law; miracles without inner change always hide a bill.'
  }
];

const TIMELINE_BEATS = [
  { ch: 1, pov: 'Shishya', title: 'Awakening & The Fleeing Boy', note: 'Warped skies, two suns, and an uncanny meeting.' },
  { ch: 2, pov: 'Sesha', title: 'The Mountain Shrine Ritual', note: 'Incense, Stone Dragon, and a lone flute note.' },
  { ch: 3, pov: 'Karan', title: 'Arrest & Descent to Narak', note: 'Condemned for stolen bread; dragged into chains.' },
  { ch: 4, pov: 'Shishya', title: 'The Burning Village · OBJECTIVE COMPLETE', note: 'Protects the boy from raiders; world dissolves in light.' },
  { ch: 6, pov: 'Karan', title: 'Defiance at the Narak Altar', note: '"A father who cannot give bread has no right to be called a father."' },
  { ch: 8, pov: 'Sesha', title: 'Aurora Over the Temple', note: 'Senses a cosmic shift when Shishya arrives in the real world.' },
  { ch: 12, pov: 'Karan', title: 'Trial Before the Underworld Judge', note: 'Breaks chains; hints of divine conspiracy.' },
  { ch: 13, pov: 'Shishya + Sesha', title: 'Entwined Dreams', note: 'Flames and flute echoes cross between worlds.' },
  { ch: 15, pov: 'All Three', title: 'Eclipse Convergence', note: 'Celestial omen brings Shishya, Sesha, and Karan together.' }
];

const OST_TRACKS = [
  { id: 'first-sage', title: 'First Sage (Theme I)', src: 'assets/sevendoors/audio/first-sage.mp3' },
  { id: 'undivine', title: 'Undivine (Narak Motif)', src: 'assets/sevendoors/audio/undivine.mp3' }
];

export async function renderFranchise() {
  const lib = await getLibrary();
  const book = lib.books.find(b => b.key === 'childofthemoon');
  const fr = lib.franchise || {
    title: 'Seven Doors',
    badge: 'Flagship Franchise',
    tagline: 'Seven planes of consciousness. Three converging fates. One price.',
    sigil: 'assets/sevendoors/sigil of volume one.png'
  };

  setWorldTheme('childofthemoon');
  highlightRail('franchise:sevendoors');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: fr.title }
  ]);
  document.title = `${fr.title} (Flagship Franchise) — Land of Myths`;

  let activeDoor = 1;
  const main = document.getElementById('appMain');

  main.innerHTML = `
    <div class="wrap franchise-wrap">
      <section class="panel franchise-hero">
        <div class="fr-hero-left">
          <div class="fr-badges">
            <span class="badge serialising">${esc(fr.badge)}</span>
            <span class="badge">Book I Announced</span>
          </div>
          <h1 class="display" style="font-size:clamp(2.1rem,4vw,3.1rem);margin:8px 0 8px">${esc(fr.title)}</h1>
          <p class="lede" style="margin:0 0 16px">${esc(fr.tagline)}</p>
          <p style="color:var(--dim);font-size:.94rem;line-height:1.65;margin:0 0 18px">
            Built separately from the four Land of Myths worlds, <strong>Seven Doors</strong> weaves intergalactic empire,
            the prison-underworld <em>Narak</em>, Upanishadic metaphysics, and three converging protagonists into one flagship saga.
          </p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <a class="btn primary" href="#/read/childofthemoon/1">Read Sample Opening →</a>
            <a class="btn ghost" href="#/book/childofthemoon">Book I: The Child of the Moon</a>
            <a class="btn ghost" href="#/lore/childofthemoon">Seven Doors Lore Codex</a>
          </div>
        </div>
        <div class="fr-hero-right">
          <img class="fr-sigil" src="${esc(fr.sigil)}" alt="Seven Doors Volume I Sigil">
        </div>
      </section>

      ${book ? `
        <section class="sec" style="padding-bottom:14px">
          <div class="sec-head">
            <h2>Flagship Novel — Book I</h2>
            <span class="count">First Novel of the Franchise</span>
          </div>
          <article class="world-card franchise-book-card" style="--card-accent:${esc(book.accent)}">
            <a class="wc-cover" href="#/book/${esc(book.key)}">
              <img src="${esc(book.cover)}" alt="${esc(book.title)}">
            </a>
            <div class="wc-body">
              <div class="wc-sub">${esc(book.subtitle)}</div>
              <h3 class="wc-title">
                <a href="#/book/${esc(book.key)}" style="color:var(--fg)">${esc(book.title)}</a>
                <span class="badge serialising">Flagship</span>
              </h3>
              <p class="wc-blurb">${esc(book.blurb)}</p>
              <div class="wc-tags">
                ${(book.moodTags || []).map(t => `<span class="wc-tag">${esc(t)}</span>`).join('')}
              </div>
              <div class="wc-foot">
                <span>${book.chaptersCount} sample ch · ${book.words.toLocaleString()} w · ${book.loreCount} lore entries</span>
                <div class="wc-actions">
                  <a class="btn-sm ghost" href="#/lore/${esc(book.key)}">Codex</a>
                  <a class="btn-sm primary" href="#/read/${esc(book.key)}/1">Read Ch. 1</a>
                </div>
              </div>
            </div>
          </article>
        </section>
      ` : ''}

      <section class="sec" style="padding-bottom:14px">
        <div class="sec-head">
          <h2>The Three Converging Protagonists</h2>
          <span class="count">Three tones, one eclipse</span>
        </div>
        <div class="fr-cast-grid">
          <a class="panel fr-cast-card" href="#/lore/childofthemoon/shishya">
            <img src="assets/sevendoors/Shishya.png" alt="Shishya">
            <div>
              <div class="eyebrow" style="margin-bottom:3px">Dreamlike · Cosmic</div>
              <h3>Shishya</h3>
              <p>Carries <strong>Linked Axis</strong> — a 60-heartbeat consciousness bond with severe karmic interest.</p>
            </div>
          </a>
          <a class="panel fr-cast-card" href="#/lore/childofthemoon/sesha">
            <img src="assets/sevendoors/Sesha.png" alt="Sesha">
            <div>
              <div class="eyebrow" style="margin-bottom:3px">Mythic · Sacred</div>
              <h3>Sesha</h3>
              <p>Mountain Shrine acolyte haunted by crimson altar flames and a lone <em>murali</em> flute.</p>
            </div>
          </a>
          <a class="panel fr-cast-card" href="#/lore/childofthemoon/karan">
            <img src="assets/sevendoors/Karan.png" alt="Karan">
            <div>
              <div class="eyebrow" style="margin-bottom:3px">Tragic · Prison-Horror</div>
              <h3>Karan</h3>
              <p>Prisoner of <strong>Narak</strong> wielding <strong>Divya-Maya</strong> — illusion that leans on reality itself.</p>
            </div>
          </a>
        </div>
      </section>

      <section class="sec">
        <div class="sec-head">
          <h2>Architecture of the Seven Doors</h2>
          <span class="count">Click any Door to inspect its plane &amp; paradox</span>
        </div>
        <div class="panel fr-doors-box">
          <div class="fr-doors-tabs" id="frDoorTabs">
            ${DOORS.map(d => `
              <button type="button" class="fr-door-btn${d.n === activeDoor ? ' on' : ''}" data-door-n="${d.n}">
                <small>Door ${d.n}</small>
                <strong>${esc(d.name)}</strong>
              </button>
            `).join('')}
          </div>
          <div class="fr-door-detail" id="frDoorDetail"></div>
        </div>
      </section>

      <section class="sec" style="padding-bottom:14px">
        <div class="sec-head">
          <h2>Ambient Franchise OST</h2>
          <span class="count">Optional reading soundtrack (paused by default)</span>
        </div>
        <div class="panel fr-ost-box">
          <div class="fr-ost-tracks" id="frOstTracks">
            ${OST_TRACKS.map((tr, idx) => `
              <button type="button" class="pill-btn${idx === 0 ? ' on' : ''}" data-ost-src="${esc(tr.src)}">♪ ${esc(tr.title)}</button>
            `).join('')}
          </div>
          <audio id="frOstAudio" controls preload="none" src="${esc(OST_TRACKS[0].src)}" style="width:100%;max-width:420px;height:36px"></audio>
        </div>
      </section>

      <section class="sec">
        <div class="sec-head">
          <h2>3-POV Convergence Timeline</h2>
          <span class="count">Spoiler-shielded up to Chapter <strong id="frTlVal">4</strong></span>
        </div>
        <div class="panel fr-tl-box">
          <div class="fr-tl-ctl">
            <label for="frTlSlider">Reveal story beats up to Chapter:</label>
            <input type="range" id="frTlSlider" min="1" max="15" value="4">
          </div>
          <div class="fr-tl-grid" id="frTlGrid"></div>
        </div>
      </section>
    </div>
  `;

  function renderDoor() {
    const d = DOORS.find(x => x.n === activeDoor) || DOORS[0];
    document.querySelectorAll('#frDoorTabs [data-door-n]').forEach(b => {
      b.classList.toggle('on', Number(b.getAttribute('data-door-n')) === activeDoor);
    });
    const det = document.getElementById('frDoorDetail');
    if (det) {
      det.innerHTML = `
        <div class="eyebrow" style="margin-bottom:4px">Door ${d.n} · ${esc(d.plane)}</div>
        <h3 style="font-family:var(--font-serif);font-weight:400;font-size:1.35rem;margin:0 0 10px">${esc(d.name)}</h3>
        <p style="margin:0 0 12px;color:var(--ink-2);line-height:1.6">${esc(d.layer)}</p>
        <div class="fr-door-shadow"><strong>Shadow / Paradox:</strong> ${esc(d.shadow)}</div>
      `;
    }
  }

  renderDoor();
  document.getElementById('frDoorTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-door-n]');
    if (!btn) return;
    activeDoor = Number(btn.getAttribute('data-door-n'));
    renderDoor();
  });

  // OST switcher
  const audioEl = document.getElementById('frOstAudio');
  document.getElementById('frOstTracks')?.addEventListener('click', e => {
    const b = e.target.closest('[data-ost-src]');
    if (!b || !audioEl) return;
    document.querySelectorAll('#frOstTracks [data-ost-src]').forEach(x => x.classList.toggle('on', x === b));
    audioEl.src = b.getAttribute('data-ost-src');
    audioEl.play().catch(() => {});
  });

  // Spoiler-Shielded 3-POV Timeline
  const tlSlider = document.getElementById('frTlSlider');
  const tlVal = document.getElementById('frTlVal');
  const tlGrid = document.getElementById('frTlGrid');
  function renderTimeline(maxCh) {
    if (tlVal) tlVal.textContent = String(maxCh);
    if (!tlGrid) return;
    tlGrid.innerHTML = TIMELINE_BEATS.map(b => {
      const locked = b.ch > maxCh;
      return `
        <div class="fr-tl-item${locked ? ' locked' : ''}">
          <div class="fr-tl-top">
            <span class="badge">${esc(b.pov)}</span>
            <small>Ch. ${b.ch}</small>
          </div>
          <strong>${locked ? 'Spoiler Shielded — Advance Slider' : esc(b.title)}</strong>
          <p>${locked ? 'Hidden until Chapter ' + b.ch + ' is unlocked.' : esc(b.note)}</p>
        </div>
      `;
    }).join('');
  }
  renderTimeline(Number(tlSlider?.value || 4));
  tlSlider?.addEventListener('input', () => renderTimeline(Number(tlSlider.value)));
}
