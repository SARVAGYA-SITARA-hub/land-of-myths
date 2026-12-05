// Interactive Chapter Reader — 4 surfaces, Typography Studio, Marginalia,
// Inline Lore Peek, Slide-Out Contents Drawer, Keyboard Shortcuts & Comments.

import {
  getLibrary, getBookChapters, getBookPositions, saveChapterPosition,
  getBookmarks, toggleBookmark, getMarginNotes, addMarginNote, deleteMarginNote,
  getTypoPrefs, saveTypoPrefs, setSheetPref, isChapterUnlocked
} from '../state.js';
import { esc, toast, showLorePeek } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { commentsHtml, mountComments, getAuthContext } from '../community.js';

let activeCleanup = null;

function applyTypography(sheetEl, typo) {
  if (!sheetEl) return;
  const fontMap = {
    serif: "Georgia, 'Palatino Linotype', 'Book Antiqua', 'Times New Roman', serif",
    sans: "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'Cascadia Code', 'Fira Code', Consolas, monospace"
  };
  sheetEl.style.setProperty('--prose-font', fontMap[typo.font] || fontMap.serif);
  sheetEl.style.setProperty('--prose-size', `${(typo.size / 100 * 1.04).toFixed(3)}rem`);
  sheetEl.style.setProperty('--prose-leading', String(typo.leading));
  sheetEl.style.setProperty('--prose-measure', typo.measure);
}

export async function renderReader(bookKey, chParam) {
  if (activeCleanup) { activeCleanup(); activeCleanup = null; }

  const chNum = Number(chParam);
  const [lib, bookData] = await Promise.all([getLibrary(), getBookChapters(bookKey)]);
  const bookMeta = lib.books.find(b => b.key === bookKey);
  const idx = bookData.chapters.findIndex(c => c.n === chNum);
  if (!bookMeta || idx < 0) {
    location.hash = `#/book/${bookKey}`;
    return;
  }

  const ch = bookData.chapters[idx];
  if (!isChapterUnlocked(ch, bookData.chapters)) {
    setWorldTheme(bookKey);
    highlightRail(`book:${bookKey}`);
    setBreadcrumbs([
      { label: 'Land of Myths', href: '#/' },
      { label: bookMeta.short, href: `#/book/${bookKey}` },
      { label: `Ch. ${ch.n} (Advance)` }
    ]);
    document.getElementById('appMain').innerHTML = `
      <div class="wrap" style="padding:48px 24px;max-width:640px">
        <div class="panel" style="padding:28px">
          <div class="eyebrow" style="margin-bottom:6px">🔒 Early-Access Chapter</div>
          <h1 class="display" style="font-size:1.7rem;margin:0 0 10px">Ch. ${ch.n}: ${esc(ch.title)}</h1>
          <p style="color:var(--dim);margin:0 0 18px">
            This is an unreleased advance chapter. Readers with the <strong>⚠ Error</strong> role can access up to <strong>2 advance chapters</strong> before public release.
          </p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <a class="btn primary" href="#/profile">Pick Error Role in Profile →</a>
            <a class="btn ghost" href="#/book/${bookKey}">Back to ${esc(bookMeta.short)}</a>
          </div>
        </div>
      </div>
    `;
    return;
  }
  const prevCh = idx > 0 ? bookData.chapters[idx - 1] : null;
  const nextCh = idx < bookData.chapters.length - 1 ? bookData.chapters[idx + 1] : null;

  setWorldTheme(bookKey);
  highlightRail(`book:${bookKey}`);
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: bookMeta.short, href: `#/book/${bookKey}` },
    { label: `Ch. ${ch.n}: ${ch.title}` }
  ]);
  document.title = `${ch.title} — ${bookMeta.short}`;

  const progWrap = document.getElementById('readProgBar');
  const progFill = progWrap?.querySelector('span');
  progWrap?.classList.add('visible');
  if (progFill) progFill.style.transform = 'scaleX(0)';

  const bookmarks = getBookmarks(bookKey);
  let isBm = bookmarks.includes(ch.n);
  let typo = getTypoPrefs();
  const currentSheet = document.documentElement.getAttribute('data-sheet') || 'paper';

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="reader-shell">
      <div class="reader-toolbar">
        <div class="rt-group">
          <a class="rt-btn" href="#/book/${bookKey}">← ${esc(bookMeta.short)}</a>
          <button type="button" class="rt-btn" id="openTocBtn" title="Contents drawer (c)">☰ Contents</button>
          <button type="button" class="rt-btn${isBm ? ' on' : ''}" id="bmBtn" title="Bookmark chapter (b)">
            ${isBm ? '★ Bookmarked' : '☆ Bookmark'}
          </button>
          <span class="read-meta-pill" id="readMetaPill"></span>
        </div>

        <div class="rt-group">
          <div class="seg" id="sheetSwitch" role="group" aria-label="Reading surface">
            <button type="button" data-sheet-val="paper" class="${currentSheet === 'paper' ? 'on' : ''}">Paper</button>
            <button type="button" data-sheet-val="dusk" class="${currentSheet === 'dusk' ? 'on' : ''}">Dusk</button>
            <button type="button" data-sheet-val="glass" class="${currentSheet === 'glass' ? 'on' : ''}">Glass</button>
            <button type="button" data-sheet-val="night" class="${currentSheet === 'night' ? 'on' : ''}">Night</button>
          </div>
          <button type="button" class="rt-btn" id="toggleStudioBtn">Aa Studio</button>
          <button type="button" class="rt-btn archivist-cite-btn" id="archivistCiteBtn" title="Archivist Perk: Copy chapter citation">📜 Cite</button>
          <button type="button" class="rt-btn" id="toggleFocusBtn" title="Focus mode (f)">⛶ Focus</button>
        </div>
      </div>

      <div class="studio-drawer" id="studioDrawer" hidden>
        <div class="studio-ctl">
          <label>Typeface</label>
          <div class="seg" data-typo-group="font">
            <button type="button" data-typo-val="serif" class="${typo.font === 'serif' ? 'on' : ''}">Serif</button>
            <button type="button" data-typo-val="sans" class="${typo.font === 'sans' ? 'on' : ''}">Sans</button>
            <button type="button" data-typo-val="mono" class="${typo.font === 'mono' ? 'on' : ''}">Mono</button>
          </div>
        </div>
        <div class="studio-ctl">
          <label>Size (<span id="sizeLbl">${typo.size}%</span>)</label>
          <div class="seg">
            <button type="button" id="sizeDown">A−</button>
            <button type="button" id="sizeReset">108%</button>
            <button type="button" id="sizeUp">A+</button>
          </div>
        </div>
        <div class="studio-ctl">
          <label>Line Spacing</label>
          <div class="seg" data-typo-group="leading">
            <button type="button" data-typo-val="1.6" class="${typo.leading === 1.6 ? 'on' : ''}">Tight</button>
            <button type="button" data-typo-val="1.78" class="${typo.leading === 1.78 ? 'on' : ''}">Balanced</button>
            <button type="button" data-typo-val="2.0" class="${typo.leading === 2.0 ? 'on' : ''}">Airy</button>
          </div>
        </div>
        <div class="studio-ctl">
          <label>Line Width</label>
          <div class="seg" data-typo-group="measure">
            <button type="button" data-typo-val="58ch" class="${typo.measure === '58ch' ? 'on' : ''}">Narrow</button>
            <button type="button" data-typo-val="68ch" class="${typo.measure === '68ch' ? 'on' : ''}">Classic</button>
            <button type="button" data-typo-val="80ch" class="${typo.measure === '80ch' ? 'on' : ''}">Wide</button>
          </div>
        </div>
      </div>

      <article class="reader-sheet" id="readerSheet">
        <header class="chead">
          <div class="chead-kicker">${esc(bookMeta.short)} · Chapter ${ch.n}</div>
          <h1>${esc(ch.title)}</h1>
          <div class="chead-stats">${ch.words.toLocaleString()} words · ~${ch.readMins} min read</div>
          <div class="chead-rule"></div>
        </header>
        <div class="prose" id="readerProse">${ch.html}</div>
        ${ch.illustration_url ? `<figure class="reader-illus"><img src="${esc(ch.illustration_url)}" alt="${esc(ch.title)} illustration"></figure>` : ''}
      </article>

      <!-- Author-only editing affordance. Rendered empty for everyone else; filled in
           after the role check below, so a reader never sees a control they cannot use
           and the markup carries no hint that one exists. -->
      <div id="authorBar"></div>

      <nav class="chend" aria-label="Chapter navigation">
        <div class="chend-top">
          ${prevCh
            ? `<a class="chend-card" id="prevChapLink" href="#/read/${bookKey}/${prevCh.n}">
                 <span class="chend-lb">← Previous Chapter</span>
                 <span class="chend-ttl">${esc(prevCh.title)}</span>
               </a>`
            : `<div class="chend-card disabled">
                 <span class="chend-lb">Beginning</span>
                 <span class="chend-ttl">This is the first chapter</span>
               </div>`}
          ${nextCh
            ? `<a class="chend-card next" id="nextChapLink" href="#/read/${bookKey}/${nextCh.n}">
                 <span class="chend-lb">Next Chapter →</span>
                 <span class="chend-ttl">${esc(nextCh.title)}</span>
               </a>`
            : `<a class="chend-card next" href="#/book/${bookKey}">
                 <span class="chend-lb">You are up to date</span>
                 <span class="chend-ttl">Return to ${esc(bookMeta.short)}</span>
               </a>`}
        </div>
        <div class="chend-meta">
          <span>Chapter ${idx + 1} of ${bookData.chapters.length}</span>
          <span class="chend-bar"><i style="width:${Math.round(((idx + 1) / bookData.chapters.length) * 100)}%"></i></span>
          <span>${Math.round(((idx + 1) / bookData.chapters.length) * 100)}%</span>
          <a href="#/book/${bookKey}">All chapters</a>
        </div>
      </nav>

      <!-- 1-Tap Chapter Reactions -->
      <section class="panel ch-reactions" id="chReactions" aria-label="Chapter reactions">
        <span class="ch-rx-lbl">How did this chapter hit?</span>
        <div class="ch-rx-row">
          <button type="button" class="pill-btn ch-rx-btn" data-rx="peak">🔥 Peak <b data-rxc="peak">0</b></button>
          <button type="button" class="pill-btn ch-rx-btn" data-rx="twist">🤯 Plot Twist <b data-rxc="twist">0</b></button>
          <button type="button" class="pill-btn ch-rx-btn" data-rx="heart">💔 Heartbreak <b data-rxc="heart">0</b></button>
          <button type="button" class="pill-btn ch-rx-btn" data-rx="chills">🥶 Chills <b data-rxc="chills">0</b></button>
        </div>
      </section>

      <!-- Interactive Reader Marginalia -->
      <section class="panel margin-notes-box" aria-label="Personal reading notes">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px">
          <strong style="font-family:var(--font-serif);font-size:1.15rem;font-weight:400">Personal Margin Notes</strong>
          <span style="font-size:.76rem;color:var(--dim)">Saved privately in your browser</span>
        </div>
        <form class="mn-form" id="mnForm">
          <input type="text" id="mnInput" maxlength="400" placeholder="Jot down a clue, quote, or theory about this chapter…">
          <button type="submit" class="btn-sm primary">Save Note</button>
        </form>
        <div class="mn-list" id="mnList"></div>
      </section>

      <!-- Supabase Reader Discussion -->
      ${commentsHtml(`${bookKey}:c${ch.n}`, bookKey, 'Reader Discussion')}
    </div>

    <!-- Slide-out Contents Drawer -->
    <aside class="toc-drawer" id="tocDrawer" aria-label="Book contents">
      <div class="toc-hd">
        <strong>${esc(bookMeta.short)}</strong>
        <button type="button" class="icon-btn" id="closeTocBtn" aria-label="Close contents">&times;</button>
      </div>
      <div class="seg" id="tocFilterSeg">
        <button type="button" class="on" data-tf="all">All (${bookData.chapters.length})</button>
        <button type="button" data-tf="bm">Bookmarks</button>
      </div>
      <div class="toc-list" id="tocList"></div>
    </aside>
  `;

  // Prevent drop cap when first paragraph starts with '[' or '"'
  const proseEl = document.getElementById('readerProse');
  const firstP = proseEl?.querySelector('p');
  if (firstP) {
    const txt = firstP.textContent.trim();
    if (txt.startsWith('[') || txt.startsWith('"') || txt.startsWith('“')) {
      firstP.classList.add('no-drop');
    }
  }

  // Word count & estimated reading time pill
  const metaPill = document.getElementById('readMetaPill');
  if (metaPill && proseEl) {
    const words = (proseEl.textContent || '').trim().split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 220));
    metaPill.textContent = `${mins} min read · ${words.toLocaleString()} words`;
  }

  document.getElementById('archivistCiteBtn')?.addEventListener('click', () => {
    const cite = `"${ch.title}" — ${bookMeta.title}, Ch. ${ch.n} (${location.href})`;
    navigator.clipboard?.writeText(cite).then(() => toast('📜 Citation copied'));
  });

  // Floating Scroll-to-Top button for long chapters
  const topBtn = document.createElement('button');
  topBtn.type = 'button';
  topBtn.className = 'back-top-btn';
  topBtn.textContent = '↑ Top';
  topBtn.setAttribute('aria-label', 'Scroll back to top');
  topBtn.hidden = true;
  topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(topBtn);
  const onScrollTopBtn = () => { topBtn.hidden = window.scrollY < 500; };
  window.addEventListener('scroll', onScrollTopBtn, { passive: true });

  const sheetEl = document.getElementById('readerSheet');
  applyTypography(sheetEl, typo);

  // 1-Tap Chapter Reactions
  const rxKey = `lom-rx-${bookKey}-${ch.n}`;
  let rxPicked = {};
  try { rxPicked = JSON.parse(localStorage.getItem(rxKey) || '{}'); } catch {}
  function syncReactions() {
    document.querySelectorAll('#chReactions [data-rx]').forEach(btn => {
      const k = btn.getAttribute('data-rx');
      const on = !!rxPicked[k];
      btn.classList.toggle('on', on);
      const b = btn.querySelector('[data-rxc]');
      if (b) b.textContent = on ? '1' : '0';
    });
  }
  syncReactions();
  document.getElementById('chReactions')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-rx]');
    if (!btn) return;
    const k = btn.getAttribute('data-rx');
    rxPicked[k] = !rxPicked[k];
    try { localStorage.setItem(rxKey, JSON.stringify(rxPicked)); } catch {}
    syncReactions();
  });

  // Surface switcher
  document.getElementById('sheetSwitch')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-sheet-val]');
    if (!btn) return;
    const val = btn.getAttribute('data-sheet-val');
    setSheetPref(val);
    document.querySelectorAll('#sheetSwitch button').forEach(b => b.classList.toggle('on', b === btn));
    // tell the rail switcher to re-sync; it lives outside the reader
    document.dispatchEvent(new CustomEvent('lom-sheet-change'));
  });

  // Typography Studio Drawer
  const studio = document.getElementById('studioDrawer');
  document.getElementById('toggleStudioBtn')?.addEventListener('click', () => {
    studio.hidden = !studio.hidden;
  });
  studio?.addEventListener('click', e => {
    const btn = e.target.closest('[data-typo-val]');
    if (!btn) return;
    const group = btn.closest('[data-typo-group]').getAttribute('data-typo-group');
    let val = btn.getAttribute('data-typo-val');
    if (group === 'leading') val = Number(val);
    typo = saveTypoPrefs({ [group]: val });
    applyTypography(sheetEl, typo);
    btn.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
  });
  document.getElementById('sizeDown')?.addEventListener('click', () => {
    typo = saveTypoPrefs({ size: Math.max(85, typo.size - 7) });
    document.getElementById('sizeLbl').textContent = `${typo.size}%`;
    applyTypography(sheetEl, typo);
  });
  document.getElementById('sizeUp')?.addEventListener('click', () => {
    typo = saveTypoPrefs({ size: Math.min(150, typo.size + 7) });
    document.getElementById('sizeLbl').textContent = `${typo.size}%`;
    applyTypography(sheetEl, typo);
  });
  document.getElementById('sizeReset')?.addEventListener('click', () => {
    typo = saveTypoPrefs({ size: 108 });
    document.getElementById('sizeLbl').textContent = `${typo.size}%`;
    applyTypography(sheetEl, typo);
  });

  // Focus Mode
  function toggleFocus() {
    document.body.classList.toggle('focus-mode');
  }
  document.getElementById('toggleFocusBtn')?.addEventListener('click', toggleFocus);

  // Bookmark button
  const bmBtn = document.getElementById('bmBtn');
  bmBtn?.addEventListener('click', () => {
    isBm = toggleBookmark(bookKey, ch.n);
    bmBtn.classList.toggle('on', isBm);
    bmBtn.textContent = isBm ? '★ Bookmarked' : '☆ Bookmark';
    toast(isBm ? `Bookmarked Chapter ${ch.n}` : `Removed bookmark on Chapter ${ch.n}`);
    renderToc();
  });

  // Inline Lore Peek Popover on glossary .gl links
  proseEl?.addEventListener('click', e => {
    const gl = e.target.closest('a.gl[data-lore]');
    if (!gl) return;
    e.preventDefault();
    const [bKey, slug] = gl.getAttribute('data-lore').split(':');
    showLorePeek(bKey, slug, gl);
  });

  // Contents Drawer
  const tocDrawer = document.getElementById('tocDrawer');
  const tocList = document.getElementById('tocList');
  let tocOnlyBm = false;

  function renderToc() {
    if (!tocList) return;
    const bms = getBookmarks(bookKey);
    const items = tocOnlyBm ? bookData.chapters.filter(c => bms.includes(c.n)) : bookData.chapters;
    if (!items.length) {
      tocList.innerHTML = '<div style="padding:16px;color:var(--dim);font-size:.84rem">No bookmarked chapters yet.</div>';
      return;
    }
    tocList.innerHTML = items.map(c => `
      <a class="toc-row${c.n === ch.n ? ' cur' : ''}" href="#/read/${bookKey}/${c.n}">
        <span class="n">${String(c.n).padStart(2, '0')}</span>
        <span class="t">${esc(c.title)}</span>
        <span class="w">${bms.includes(c.n) ? '★ ' : ''}${c.words.toLocaleString()}</span>
      </a>
    `).join('');
  }
  renderToc();

  document.getElementById('openTocBtn')?.addEventListener('click', () => {
    tocDrawer.classList.add('open');
    tocList.querySelector('.cur')?.scrollIntoView({ block: 'center' });
  });
  document.getElementById('closeTocBtn')?.addEventListener('click', () => tocDrawer.classList.remove('open'));
  document.getElementById('tocFilterSeg')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-tf]');
    if (!btn) return;
    tocOnlyBm = btn.getAttribute('data-tf') === 'bm';
    document.querySelectorAll('#tocFilterSeg button').forEach(b => b.classList.toggle('on', b === btn));
    renderToc();
  });

  // Margin Notes
  const mnList = document.getElementById('mnList');
  const mnForm = document.getElementById('mnForm');
  const mnInput = document.getElementById('mnInput');

  function renderNotes() {
    const notes = getMarginNotes(bookKey, ch.n);
    if (!notes.length) {
      mnList.innerHTML = '<div style="font-size:.82rem;color:var(--faint)">No notes on this chapter yet.</div>';
      return;
    }
    mnList.innerHTML = notes.map(n => `
      <div class="mn-item">
        <span>${esc(n.text)}</span>
        <button type="button" class="mn-del" data-mn-del="${esc(n.id)}" title="Delete note">&times;</button>
      </div>
    `).join('');
  }
  renderNotes();

  mnForm?.addEventListener('submit', e => {
    e.preventDefault();
    const val = mnInput.value.trim();
    if (!val) return;
    addMarginNote(bookKey, ch.n, val);
    mnInput.value = '';
    renderNotes();
    toast('Margin note saved');
  });
  mnList?.addEventListener('click', e => {
    const del = e.target.closest('[data-mn-del]');
    if (!del) return;
    deleteMarginNote(bookKey, ch.n, del.getAttribute('data-mn-del'));
    renderNotes();
  });

  // Mount Supabase comments
  mountComments();

  // ---- Author-only: edit this chapter / attach an illustration -------------------
  // Only rendered when the signed-in profile holds the author or moderator role. The
  // real gate is Supabase RLS on the chapters table, not this check: hiding a button is
  // convenience, the policy is the lock.
  (async () => {
    const bar = document.getElementById('authorBar');
    if (!bar) return;
    let ctx;
    try { ctx = await getAuthContext(); } catch { return; }
    const canEdit = !!(ctx?.session?.user && (ctx.role === 'author' || ctx.role === 'moderator'));
    if (!canEdit) return;

    bar.innerHTML = `
      <div class="author-bar">
        <span class="author-bar-tag">Author</span>
        <strong>${esc(bookMeta.short)} · Ch. ${ch.n}</strong>
        <span class="author-bar-note">${ch.illustration_url ? 'Illustration attached' : 'No illustration yet'}</span>
        <a class="btn-sm primary" href="#/admin?book=${encodeURIComponent(bookKey)}&ch=${ch.n}">Edit chapter &amp; illustration</a>
      </div>`;
  })();

  // Scroll Progress + Position Resume
  const positions = getBookPositions(bookKey);
  const saved = positions[ch.n];
  if (saved && saved.y > 350) {
    setTimeout(() => {
      const bar = document.createElement('div');
      bar.className = 'toast';
      bar.style.display = 'flex';
      bar.style.gap = '12px';
      bar.style.alignItems = 'center';
      bar.innerHTML = `<span>Resume at ${saved.pct}%?</span><button type="button" class="btn-sm primary">Jump</button>`;
      document.getElementById('toastStack')?.appendChild(bar);
      bar.querySelector('button').addEventListener('click', () => {
        window.scrollTo({ top: saved.y, behavior: 'smooth' });
        bar.remove();
      });
      setTimeout(() => bar.remove(), 7000);
    }, 150);
  }

  let ticking = false;
  let lastSave = 0;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (!proseEl) return;
      const r = proseEl.getBoundingClientRect();
      const total = Math.max(1, r.height - window.innerHeight);
      const pct = Math.max(0, Math.min(1, -r.top / total));
      if (progFill) progFill.style.transform = `scaleX(${pct})`;
      const now = Date.now();
      if (now - lastSave > 650) {
        lastSave = now;
        saveChapterPosition(bookKey, ch.n, window.scrollY, pct * 100);
      }
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  // Reader Keyboard Shortcuts
  function onKey(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!document.getElementById('cmdModal').hidden || !document.getElementById('authModal').hidden) return;
    if (e.key === 'j' || e.key === 'ArrowRight') {
      if (nextCh) location.hash = `#/read/${bookKey}/${nextCh.n}`;
    } else if (e.key === 'k' || e.key === 'ArrowLeft') {
      if (prevCh) location.hash = `#/read/${bookKey}/${prevCh.n}`;
    } else if (e.key === 'b') {
      bmBtn?.click();
    } else if (e.key === 'c') {
      tocDrawer.classList.toggle('open');
    } else if (e.key === 'f') {
      toggleFocus();
    } else if (e.key === 'Escape' && tocDrawer.classList.contains('open')) {
      tocDrawer.classList.remove('open');
    }
  }
  document.addEventListener('keydown', onKey);

  activeCleanup = () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('scroll', onScrollTopBtn);
    document.removeEventListener('keydown', onKey);
    topBtn.remove();
  };
}
