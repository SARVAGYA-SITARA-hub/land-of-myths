// Application Entrypoint — Wires Router, Canvas, Switches, Shortcuts, and Views.

import { initSkyCanvas } from './canvas.js';
import { setMotionPref, setSurfacePref, setSheetPref, getPersonaPref, setPersonaPref, getLibrary } from './state.js';
import { initCommandPalette, openCommandPalette, initLorePeek, initLightbox, toast } from './components.js';
import { initAuthModal } from './community.js';
import { addRoute, dispatchRoute } from './router.js';
import { renderHome } from './views/home.js';
import { renderBook } from './views/book.js';
import { renderReader } from './views/reader.js';
import { renderCodex } from './views/codex.js';
import { renderAtlas } from './views/atlas.js';
import { renderCosmos } from './views/cosmos.js';
import { renderFranchise } from './views/franchise.js';
import { renderAdmin } from './views/admin.js';
import { renderProfile } from './views/profile.js';
import { renderGallery } from './views/gallery.js';
import { renderGazette } from './views/gazette.js';
import { renderStart, renderAbout, renderRights } from './views/pages.js';

function initShellPreferences() {
  const motionSw = document.getElementById('motionSwitch');
  const surfaceSw = document.getElementById('surfaceSwitch');
  const sheetSw = document.getElementById('railSheetSwitch');

  // `data-surface` (chrome) and `data-sheet` (prose sheet) are separate axes and
  // must sync independently. The reader renders its own pills from currentSheet,
  // so setting the attribute here is enough for those to stay consistent.
  function syncButtons() {
    const m = document.documentElement.getAttribute('data-motion') || 'full';
    const s = document.documentElement.getAttribute('data-surface') || 'glass';
    const h = document.documentElement.getAttribute('data-sheet') || 'paper';
    motionSw?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.getAttribute('data-motion-val') === m));
    surfaceSw?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.getAttribute('data-surface-val') === s));
    sheetSw?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.getAttribute('data-sheet-val') === h));
  }
  syncButtons();

  motionSw?.addEventListener('click', e => {
    const btn = e.target.closest('[data-motion-val]');
    if (!btn) return;
    setMotionPref(btn.getAttribute('data-motion-val'));
    syncButtons();
  });

  surfaceSw?.addEventListener('click', e => {
    const btn = e.target.closest('[data-surface-val]');
    if (!btn) return;
    setSurfacePref(btn.getAttribute('data-surface-val'));
    syncButtons();
  });

  sheetSw?.addEventListener('click', e => {
    const btn = e.target.closest('[data-sheet-val]');
    if (!btn) return;
    setSheetPref(btn.getAttribute('data-sheet-val'));
    syncButtons();
  });

  // the reader's own pills change data-sheet directly; keep the rail in step
  document.addEventListener('lom-sheet-change', syncButtons);

  // Unified sidebar / rail toggle (topbar #railToggle works on both desktop and mobile)
  const rail = document.getElementById('rail');
  const backdrop = document.getElementById('railBackdrop');
  const toggleBtn = document.getElementById('railToggle');
  const railKey = 'lom-rail-open';
  const isMobile = () => window.matchMedia('(max-width: 980px)').matches;

  function syncRail() {
    const open = isMobile()
      ? !!rail?.classList.contains('open')
      : document.documentElement.getAttribute('data-rail') === 'open';
    toggleBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (toggleBtn) toggleBtn.textContent = open ? '✕' : '☰';
  }

  function setRail(open) {
    if (isMobile()) {
      rail?.classList.toggle('open', open);
      backdrop?.classList.toggle('open', open);
    } else {
      document.documentElement.setAttribute('data-rail', open ? 'open' : 'closed');
      try { localStorage.setItem(railKey, open ? '1' : '0'); } catch {}
    }
    syncRail();
  }

  // DEFAULT OPEN on desktop, not closed.
  // The rail used to stand permanently open, so the Reader Account button and the
  // reading-surface switcher (#railSheetSwitch) were always on screen. Defaulting
  // `data-rail` to closed shows a first-time visitor a 68px icon column with both
  // controls measuring 0px wide, which is indistinguishable from the features having
  // been removed. Collapse is opt-in: only an explicit stored '0' closes it.
  let storedRail = null;
  try { storedRail = localStorage.getItem(railKey); } catch {}
  document.documentElement.setAttribute(
    'data-rail',
    storedRail === '0' && !isMobile() ? 'closed' : 'open'
  );
  syncRail();

  toggleBtn?.addEventListener('click', () => {
    const open = isMobile()
      ? !rail?.classList.contains('open')
      : document.documentElement.getAttribute('data-rail') !== 'open';
    setRail(open);
  });
  backdrop?.addEventListener('click', () => setRail(false));
  document.getElementById('railCloseMobile')?.addEventListener('click', () => setRail(false));
  window.addEventListener('resize', syncRail);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (isMobile() && rail?.classList.contains('open')) setRail(false);
      else if (!isMobile() && document.documentElement.getAttribute('data-rail') === 'open') setRail(false);
    }
  });

  document.addEventListener('click', e => {
    if (isMobile()) return;
    if (document.documentElement.getAttribute('data-rail') !== 'open') return;
    if (e.target.closest('.rail') || e.target.closest('[data-rail-toggle]')) return;
    setRail(false);
  });


  // Deter casual copying/saving of chapter prose and artwork (inputs/comments stay unaffected)
  const isProtectedTarget = el => !!(
    el?.closest?.('.reader-prose') ||
    el?.closest?.('.book-cover-lg, .world-cover, .art-card, .lightbox-dialog')
  );
  document.addEventListener('contextmenu', e => {
    if (isProtectedTarget(e.target)) e.preventDefault();
  });
  document.addEventListener('dragstart', e => {
    if (e.target?.tagName === 'IMG' || isProtectedTarget(e.target)) e.preventDefault();
  });
  document.addEventListener('copy', e => {
    if (e.target?.closest?.('.reader-prose')) e.preventDefault();
  });

  // Focus mode exit button
  document.getElementById('exitFocusBtn')?.addEventListener('click', () => {
    document.body.classList.remove('focus-mode');
  });

  // Global search shortcuts: "/" or Ctrl/Cmd+K
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
      return;
    }
    if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      openCommandPalette();
    }
  });
}

// Register Routes
addRoute(/^\/$/, () => renderHome());
addRoute(/^\/book\/([a-z0-9]+)$/, ([book]) => renderBook(book));
addRoute(/^\/read\/([a-z0-9]+)\/(\d+)$/, ([book, ch]) => renderReader(book, ch));
addRoute(/^\/lore\/([a-z0-9]+)(?:\/([^/]+))?$/, ([book, slug]) => renderCodex(book, slug || ''));
addRoute(/^\/atlas$/, () => renderAtlas());
addRoute(/^\/cosmos(?:\/([a-z0-9]+))?$/, ([world]) => renderCosmos(world || ''));
addRoute(/^\/franchise\/([a-z0-9]+)$/, () => renderFranchise());
addRoute(/^\/admin$/, () => renderAdmin());
addRoute(/^\/gallery(?:\/([a-z0-9]+))?$/, ([book]) => renderGallery(book || 'all'));
addRoute(/^\/feed(?:\/([a-z0-9-]+))?$/, ([id]) => renderGazette(id || ''));
addRoute(/^\/start$/, () => renderStart());
addRoute(/^\/about$/, () => renderAbout());
addRoute(/^\/rights$/, () => renderRights());
addRoute(/^\/profile$/, () => renderProfile());

// Bootstrap
setPersonaPref(getPersonaPref());
initSkyCanvas();
initShellPreferences();
initCommandPalette();
initLorePeek();
initLightbox();
initAuthModal();

document.getElementById('wayfarerJumpBtn')?.addEventListener('click', async () => {
  try {
    const lib = await getLibrary();
    const readable = (lib.books || []).filter(b => (b.chapters || []).length > 0);
    if (!readable.length) return;
    const book = readable[Math.floor(Math.random() * readable.length)];
    const ch = book.chapters[Math.floor(Math.random() * book.chapters.length)];
    toast(`Wayfarer Jump → ${book.short} Ch. ${ch.n}`);
    location.hash = `#/read/${book.key}/${ch.n}`;
  } catch {}
});

window.addEventListener('hashchange', dispatchRoute);
dispatchRoute();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
