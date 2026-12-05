// Interactive World Atlas — Smooth Pan, Zoom & Clickable Kingdom/Region Pins.

import { getLibrary } from '../state.js';
import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';

export async function renderAtlas() {
  const lib = await getLibrary();
  const maps = lib.maps || [];
  let activeIdx = 0;

  highlightRail('atlas');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'World Atlas' }
  ]);
  document.title = 'World Atlas — Land of Myths';

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="wrap" style="padding-top:30px;padding-bottom:50px">
      <div class="eyebrow">Cartography</div>
      <h1 class="display" style="font-size:clamp(1.9rem,3.6vw,2.8rem);margin-bottom:8px">Interactive World Atlas</h1>
      <p class="lede" style="margin-bottom:20px">Drag to pan, scroll to zoom, and click any region pin to inspect its lore dossier.</p>

      <div class="book-tabs" id="atlasTabs" style="margin-bottom:16px">
        ${maps.map((m, i) => `
          <button type="button" class="book-tab${i === 0 ? ' on' : ''}" data-map-idx="${i}">
            ${esc(m.title)}
          </button>
        `).join('')}
        <a class="book-tab" href="#/cosmos" style="margin-left:auto">◎ Orbital Cosmos View →</a>
      </div>

      <div class="atlas-stage" id="atlasStage">
        <div class="atlas-hud">
          <button type="button" id="zoomIn" title="Zoom in">+</button>
          <button type="button" id="zoomOut" title="Zoom out">−</button>
          <button type="button" id="zoomReset" title="Reset view">⟲</button>
        </div>
        <div class="atlas-world" id="atlasWorld">
          <img id="atlasImg" src="" alt="">
          <div id="atlasPins"></div>
        </div>
      </div>

      <div class="panel" id="atlasInfo" style="margin-top:16px;padding:16px 20px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap"></div>
    </div>
  `;

  const stage = document.getElementById('atlasStage');
  const worldEl = document.getElementById('atlasWorld');
  const imgEl = document.getElementById('atlasImg');
  const pinsEl = document.getElementById('atlasPins');
  const infoEl = document.getElementById('atlasInfo');

  let scale = 1, tx = 0, ty = 0;
  let dragging = false, startX = 0, startY = 0;

  function applyTransform() {
    worldEl.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }

  function fitMap() {
    if (!imgEl.naturalWidth) return;
    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    scale = Math.min(sw / imgEl.naturalWidth, sh / imgEl.naturalHeight);
    tx = (sw - imgEl.naturalWidth * scale) / 2;
    ty = (sh - imgEl.naturalHeight * scale) / 2;
    applyTransform();
  }

  function loadMap(idx) {
    activeIdx = idx;
    const m = maps[idx];
    setWorldTheme(m.book);
    imgEl.onload = fitMap;
    imgEl.src = m.src;
    imgEl.alt = m.title;
    pinsEl.innerHTML = (m.pins || []).map(p => `
      <button type="button" class="atlas-pin" data-pin-book="${esc(p.book)}" data-pin-slug="${esc(p.slug)}"
              data-pin-label="${esc(p.label)}" data-pin-note="${esc(p.note)}"
              style="left:${p.x}%;top:${p.y}%">
        <span>⌖</span><span>${esc(p.label)}</span>
      </button>
    `).join('');
    infoEl.innerHTML = `
      <div>
        <strong style="font-family:var(--font-serif);font-size:1.1rem">${esc(m.title)}</strong>
        <div style="font-size:.84rem;color:var(--dim)">${esc(m.description)}</div>
      </div>
      <a class="btn-sm ghost" href="#/lore/${esc(m.book)}">Open ${esc(m.book === 'chronicles' ? 'Chronicles' : 'ATTH')} Codex →</a>
    `;
  }

  loadMap(0);

  document.getElementById('atlasTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-map-idx]');
    if (!btn) return;
    document.querySelectorAll('#atlasTabs button').forEach(b => b.classList.toggle('on', b === btn));
    loadMap(Number(btn.getAttribute('data-map-idx')));
  });

  pinsEl.addEventListener('click', e => {
    const pin = e.target.closest('.atlas-pin');
    if (!pin) return;
    e.stopPropagation();
    const b = pin.getAttribute('data-pin-book');
    const s = pin.getAttribute('data-pin-slug');
    const lbl = pin.getAttribute('data-pin-label');
    const note = pin.getAttribute('data-pin-note');
    infoEl.innerHTML = `
      <div>
        <strong style="font-family:var(--font-serif);font-size:1.15rem">${esc(lbl)}</strong>
        <div style="font-size:.84rem;color:var(--dim)">${esc(note)}</div>
      </div>
      <a class="btn-sm primary" href="#/lore/${esc(b)}/${esc(s)}">Open Lore Entry →</a>
    `;
  });

  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.atlas-pin, .atlas-hud')) return;
    dragging = true;
    startX = e.clientX - tx;
    startY = e.clientY - ty;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!dragging) return;
    tx = e.clientX - startX;
    ty = e.clientY - startY;
    applyTransform();
  });
  stage.addEventListener('pointerup', () => { dragging = false; });

  stage.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    const next = Math.max(0.35, Math.min(3.5, scale * factor));
    tx = mx - (mx - tx) * (next / scale);
    ty = my - (my - ty) * (next / scale);
    scale = next;
    applyTransform();
  }, { passive: false });

  document.getElementById('zoomIn')?.addEventListener('click', () => { scale = Math.min(3.5, scale * 1.25); applyTransform(); });
  document.getElementById('zoomOut')?.addEventListener('click', () => { scale = Math.max(0.35, scale * 0.8); applyTransform(); });
  document.getElementById('zoomReset')?.addEventListener('click', fitMap);
}
