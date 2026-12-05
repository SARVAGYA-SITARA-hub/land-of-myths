// Land of Myths — Lightweight PWA Service Worker Foundation (Offline & Fast Cache).
//
// BUMP CACHE_NAME ON EVERY RELEASE. The activate handler deletes every cache whose
// name differs, which is the only mechanism that evicts a stale shell. It once sat at
// 'lom-shell-v3' while index.html had moved on an asset version ahead, so returning
// visitors kept the v3 shell: the rail rendered from an older main.js and pages added
// after v3 (#/cosmos, #/profile) appeared to be missing even though they deployed fine.
//
// The asset-version query on the shell assets must match what index.html actually
// requests. If they drift again the precache silently fetches a URL nobody uses, and
// caches nothing useful — addAll tolerates that because it is wrapped in .catch().
const CACHE_NAME = 'lom-shell-v13';
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles/tokens.css?v=13',
  './styles/app.css?v=13',
  './assets/sigil/sigil-icon.png',
  './site.webmanifest'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(c => c.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // NEVER serve HTML from cache when the network answers.
  // The SPA shell decides which routes exist, so a cached index.html can hide whole
  // pages from a reader whose browser is online. index.html is network-only and the
  // cache is a pure offline fallback.
  const isShell = req.mode === 'navigate' ||
                  url.pathname.endsWith('/') ||
                  url.pathname.endsWith('index.html');

  // Network-first (bypassing the HTTP cache) for JSON/JS/HTML/CSS so updates appear
  // immediately; fall back to cache only when the network fails.
  event.respondWith(
    fetch(new Request(req, { cache: 'no-cache' }))
      .then(res => {
        if (res.ok && res.type === 'basic' && !isShell) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
