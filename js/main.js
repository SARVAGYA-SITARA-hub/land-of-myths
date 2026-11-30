// Application Entrypoint — Wires Router, Canvas, Switches, Shortcuts, and Views.

import { initSkyCanvas } from './canvas.js';
import { setMotionPref, setSurfacePref, setSheetPref } from './state.js';
import { initCommandPalette, openCommandPalette, initLorePeek, initLightbox } from './components.js';
import { initAuthModal, openAuthModal } from './community.js';
import { addRoute, dispatchRoute } from './router.js';
import { renderHome } from './views/home.js';
import { renderBook } from './views/book.js';
import { renderReader } from './views/reader.js';
import { renderCodex } from './views/codex.js';
import { renderAtlas } from './views/atlas.js';
import { renderGallery } from './views/gallery.js';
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

  // Mobile rail drawer toggle
  const rail = document.getElementById('rail');
  const backdrop = document.getElementById('railBackdrop');
  const toggleBtn = document.getElementById('railToggle');
  function toggleRail(open) {
    rail?.classList.toggle('open', open);
    backdrop?.classList.toggle('open', open);
    toggleBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  toggleBtn?.addEventListener('click', () => toggleRail(!rail?.classList.contains('open')));
  backdrop?.addEventListener('click', () => toggleRail(false));

  /* Desktop rail panel: a pinned click toggle, NOT hover.
     Kept as its own function because the two breakpoints have genuinely different
     mechanisms - this one resizes the rail in place (data-rail on <html>, read by
     app.css), the mobile one slides it off-canvas with .open. */
  const railDesktopBtn = document.getElementById('railToggleDesktop');
  const railKey = 'lom-rail-open';

  function syncRail() {
    const open = document.documentElement.getAttribute('data-rail') === 'open';
    railDesktopBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    // say which way it will go, not what it currently is
    if (railDesktopBtn) railDesktopBtn.textContent = open ? '✕' : '☰';
  }

  function setRail(open) {
    document.documentElement.setAttribute('data-rail', open ? 'open' : 'closed');
    try { localStorage.setItem(railKey, open ? '1' : '0'); } catch {}
    syncRail();
  }

  // restore before first paint would be ideal, but a wrong paint of one frame is
  // cheaper than inlining this into the head for a chrome preference.
  try {
    if (localStorage.getItem(railKey) === '1') {
      document.documentElement.setAttribute('data-rail', 'open');
    }
  } catch {}
  document.documentElement.hasAttribute('data-rail') ||
    document.documentElement.setAttribute('data-rail', 'closed');
  syncRail();

  railDesktopBtn?.addEventListener('click', () =>
    setRail(document.documentElement.getAttribute('data-rail') !== 'open'));

  // Escape closes it, matching every other overlay in the shell.
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.documentElement.getAttribute('data-rail') === 'open') {
      setRail(false);
    }
  });

  // Clicking away closes it. Ignore clicks inside the rail itself (so using the
  // panel does not dismiss it) and on the toggle (which handles itself).
  document.addEventListener('click', e => {
    if (document.documentElement.getAttribute('data-rail') !== 'open') return;
    if (e.target.closest('.rail') || e.target.closest('[data-rail-toggle]')) return;
    setRail(false);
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
addRoute(/^\/gallery(?:\/([a-z0-9]+))?$/, ([book]) => renderGallery(book || 'all'));
addRoute(/^\/start$/, () => renderStart());
addRoute(/^\/about$/, () => renderAbout());
addRoute(/^\/rights$/, () => renderRights());
addRoute(/^\/profile$/, () => { renderHome(); openAuthModal(); });

// Bootstrap
initSkyCanvas();
initShellPreferences();
initCommandPalette();
initLorePeek();
initLightbox();
initAuthModal();

window.addEventListener('hashchange', dispatchRoute);
dispatchRoute();
