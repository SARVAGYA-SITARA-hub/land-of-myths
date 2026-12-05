// Hash router, breadcrumb sync, and world-theme coordinator.

import { setCanvasWorld } from './canvas.js';
import { hideLorePeek } from './components.js';

const routes = [];
let lastQuery = new URLSearchParams();

/** Query params from the current hash route, e.g. #/admin?book=atth&ch=1 */
export function getRouteQuery() {
  return lastQuery;
}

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

let routeCleanup = null;

export function registerRouteCleanup(fn) {
  routeCleanup = typeof fn === 'function' ? fn : null;
}

export async function dispatchRoute() {
  if (routeCleanup) {
    try { routeCleanup(); } catch {}
    routeCleanup = null;
  }
  hideLorePeek();
  // Clean up focus mode & reading progress bar unless reader re-enables them
  document.getElementById('readProgBar')?.classList.remove('visible');
  if (!location.hash.startsWith('#/read/')) {
    document.body.classList.remove('focus-mode');
  }

  // Close mobile rail drawer on navigation
  document.getElementById('rail')?.classList.remove('open');
  document.getElementById('railBackdrop')?.classList.remove('open');

  // If URL hash contains Supabase OAuth / recovery access_token, let initAuthModal process it
  const rawHash = location.hash || '#/';
  if (rawHash.includes('access_token=')) {
    return;
  }

  const path = rawHash.replace(/^#/, '') || '/';

  // Strip a query string before matching. Route patterns are anchored (`^/admin$`), so a
  // deep link like #/admin?book=atth&ch=1 would otherwise never match any route and fall
  // through to the 404 view. Query params stay readable via location.hash for the views
  // that want them (Chapter Studio reads ?book= and ?ch=).
  const [pathOnly, queryStr = ''] = path.split('?');
  lastQuery = new URLSearchParams(queryStr);

  for (const r of routes) {
    const m = pathOnly.match(r.pattern);
    if (m) {
      try {
        await r.handler(m.slice(1));
        window.scrollTo({ top: 0, behavior: 'instant' });
      } catch (err) {
        console.error('Route error:', err);
        const main = document.getElementById('appMain');
        if (main) {
          main.innerHTML = `
            <div class="wrap" style="padding:48px 24px;max-width:640px">
              <div class="panel" style="padding:26px">
                <div class="eyebrow" style="margin-bottom:6px">Archive Notice</div>
                <h1 class="display" style="font-size:1.65rem;margin:0 0 10px">Could not load this view</h1>
                <p style="color:var(--dim);margin:0 0 18px">A network or data error interrupted loading. Please check your connection and try again.</p>
                <div style="display:flex;gap:10px;flex-wrap:wrap">
                  <button type="button" class="btn primary" id="routeRetryBtn">Retry</button>
                  <a class="btn ghost" href="#/">Return Home</a>
                </div>
              </div>
            </div>
          `;
          document.getElementById('routeRetryBtn')?.addEventListener('click', () => dispatchRoute());
        }
      }
      return;
    }
  }

  // Fallback 404 view
  const main = document.getElementById('appMain');
  if (main) {
    setWorldTheme('site');
    setBreadcrumbs([{ label: 'Land of Myths', href: '#/' }, { label: 'Not Found' }]);
    document.title = 'Page Not Found — Land of Myths';
    main.innerHTML = `
      <div class="wrap" style="padding:48px 24px;max-width:640px">
        <div class="panel" style="padding:26px">
          <div class="eyebrow" style="margin-bottom:6px">404</div>
          <h1 class="display" style="font-size:1.65rem;margin:0 0 10px">Page not found in the Archive</h1>
          <p style="color:var(--dim);margin:0 0 18px">The requested chapter, world, or dossier could not be located.</p>
          <a class="btn primary" href="#/">Return to Library</a>
        </div>
      </div>
    `;
  }
}
