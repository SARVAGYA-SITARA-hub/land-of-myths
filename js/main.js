// Application Entrypoint — Wires Router, Canvas, Switches, Shortcuts, and Views.

import { initSkyCanvas } from './canvas.js';
import { setMotionPref, setSurfacePref } from './state.js';
import { initCommandPalette, openCommandPalette, initLorePeek, initLightbox } from './components.js';
import { initAuthModal } from './community.js';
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

  function syncButtons() {
    const m = document.documentElement.getAttribute('data-motion') || 'full';
    const s = document.documentElement.getAttribute('data-surface') || 'glass';
    motionSw?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.getAttribute('data-motion-val') === m));
    surfaceSw?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.getAttribute('data-surface-val') === s));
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

// Bootstrap
initSkyCanvas();
initShellPreferences();
initCommandPalette();
initLorePeek();
initLightbox();
initAuthModal();

window.addEventListener('hashchange', dispatchRoute);
dispatchRoute();
