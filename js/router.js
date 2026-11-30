// Hash router, breadcrumb sync, and world-theme coordinator.

import { setCanvasWorld } from './canvas.js';
import { hideLorePeek } from './components.js';

const routes = [];

export function addRoute(pattern, handler) {
  routes.push({ pattern, handler });
}

export function setWorldTheme(worldKey = 'site') {
  document.body.setAttribute('data-world', worldKey || 'site');
  setCanvasWorld(worldKey || 'site');
}

export function setBreadcrumbs(items) {
  const el = document.getElementById('topbarCrumbs');
  if (!el) return;
  el.innerHTML = items.map((item, idx) => {
    const isLast = idx === items.length - 1;
    const sep = idx > 0 ? '<span class="sep">/</span>' : '';
    if (isLast || !item.href) {
      return `${sep}<span class="cur">${item.label}</span>`;
    }
    return `${sep}<a href="${item.href}">${item.label}</a>`;
  }).join('');
}

export function highlightRail(routeKey) {
  document.querySelectorAll('#railNav .ri').forEach(a => {
    const r = a.getAttribute('data-route');
    a.classList.toggle('on', r === routeKey);
  });
}

export async function dispatchRoute() {
  hideLorePeek();
  // Clean up focus mode & reading progress bar unless reader re-enables them
  document.getElementById('readProgBar')?.classList.remove('visible');
  if (!location.hash.startsWith('#/read/')) {
    document.body.classList.remove('focus-mode');
  }

  // Close mobile rail drawer on navigation
  document.getElementById('rail')?.classList.remove('open');
  document.getElementById('railBackdrop')?.classList.remove('open');

  // If URL hash contains Supabase OAuth access_token, keep home
  const rawHash = location.hash || '#/';
  if (rawHash.includes('access_token=')) {
    location.hash = '#/';
    return;
  }

  const path = rawHash.replace(/^#/, '') || '/';
  for (const r of routes) {
    const m = path.match(r.pattern);
    if (m) {
      await r.handler(m.slice(1));
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
  }

  // Fallback to home
  location.hash = '#/';
}
