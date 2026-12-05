// Interactive Lore Codex — Spoiler Shield, Section Filter, Wikilink Graph & Comments.

import { getLibrary, getBookLore, getSpoilerShield, saveSpoilerShield } from '../state.js';
import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { commentsHtml, mountComments } from '../community.js';

function drawConstellationGraph(canvas, entries, bookKey, accent) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 720;
  const h = canvas.clientHeight || 460;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Build nodes grouped roughly by section on a golden-angle spiral / circle
  const cx = w / 2, cy = h / 2;
  const R = Math.min(w, h) * 0.36;
  const nodes = entries.map((e, i) => {
    const angle = (i / Math.max(1, entries.length)) * Math.PI * 2 - Math.PI / 2;
    const rad = R * (0.68 + ((i % 3) * 0.16));
    return {
      slug: e.slug,
      title: e.title,
      section: e.section,
      links: e.links || [],
      x: cx + Math.cos(angle) * rad,
      y: cy + Math.sin(angle) * rad,
      r: Math.min(13, 6 + (e.links?.length || 0) * 1.4)
    };
  });

  const bySlug = Object.fromEntries(nodes.map(n => [n.slug, n]));
  let hovered = null;

  function render() {
    ctx.clearRect(0, 0, w, h);

    // Draw edges
    for (const a of nodes) {
      for (const target of a.links) {
        const b = bySlug[target];
        if (!b) continue;
        const active = hovered && (hovered.slug === a.slug || hovered.slug === b.slug);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = active ? accent : 'rgba(255,255,255,0.14)';
        ctx.lineWidth = active ? 1.8 : 1;
        ctx.stroke();
      }
    }

    // Draw nodes
    for (const n of nodes) {
      const isHov = hovered && hovered.slug === n.slug;
      const isConn = hovered && (hovered.links.includes(n.slug) || n.links.includes(hovered.slug));
      ctx.beginPath();
      ctx.arc(n.x, n.y, isHov ? n.r + 3 : n.r, 0, Math.PI * 2);
      ctx.fillStyle = isHov ? '#ffffff' : (isConn ? accent : 'rgba(201,164,92,0.58)');
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `${isHov ? '600 ' : ''}11.5px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = isHov || isConn || !hovered ? '#ede7db' : 'rgba(237,231,219,0.42)';
      ctx.textAlign = 'center';
      ctx.fillText(n.title, n.x, n.y + n.r + 14);
    }
  }

  render();

  canvas.addEventListener('pointermove', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    hovered = nodes.find(n => Math.hypot(n.x - mx, n.y - my) <= n.r + 8) || null;
    canvas.style.cursor = hovered ? 'pointer' : 'default';
    render();
  });

  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const hit = nodes.find(n => Math.hypot(n.x - mx, n.y - my) <= n.r + 8);
    if (hit) location.hash = `#/lore/${bookKey}/${hit.slug}`;
  });
}

export async function renderCodex(bookKey = 'chronicles', slug = '') {
  const lib = await getLibrary();
  const book = lib.books.find(b => b.key === bookKey) || lib.books[0];
  const loreData = await getBookLore(book.key);
  const entries = loreData.entries || [];

  setWorldTheme(book.key);
  highlightRail('lore');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: book.short, href: `#/book/${book.key}` },
    { label: 'Lore Codex' }
  ]);
  document.title = `Lore Codex — ${book.short}`;

  const maxCh = Math.max(1, book.chaptersCount);
  let shield = getSpoilerShield(book.key, maxCh);
  let searchQ = '';
  let viewMode = 'read'; // read | graph

  // Group entries by section
  const sections = {};
  for (const e of entries) {
    const sec = e.section || 'Worldbuilding';
    (sections[sec] = sections[sec] || []).push(e);
  }

  const activeEntry = slug ? entries.find(e => e.slug === slug) : null;

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="wrap">
      <div class="codex-top">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap">
          <div>
            <div class="eyebrow">Worldbuilding Archive · Kept Strictly Separate</div>
            <h1 class="display" style="font-size:clamp(1.8rem,3.4vw,2.6rem);margin-bottom:6px">${esc(book.short)} Codex</h1>
          </div>
          <div class="seg" id="codexViewSeg">
            <button type="button" data-cv="read" class="on">Codex Entries</button>
            <button type="button" data-cv="graph">Constellation Graph</button>
          </div>
        </div>

        <div class="book-tabs">
          ${lib.books.map(b => `
            <a class="book-tab${b.key === book.key ? ' on' : ''}" href="#/lore/${b.key}">
              ${esc(b.short)} (${b.loreCount})
            </a>
          `).join('')}
        </div>

        <div class="panel codex-controls">
          <input type="search" id="codexFilter" class="chap-filter-input" placeholder="Filter lore entries…">
          <div class="spoiler-shield">
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
              <input type="checkbox" id="shieldToggle" ${shield.enabled ? 'checked' : ''}>
              <span>Spoiler Shield</span>
            </label>
            ${book.chaptersCount ? `
              <input type="range" id="shieldRange" min="1" max="${maxCh}" value="${Math.min(maxCh, shield.upTo)}" ${shield.enabled ? '' : 'disabled'}>
              <span id="shieldLbl" style="color:var(--dim)">${shield.enabled ? `Up to Ch. ${shield.upTo}` : 'All public entries visible'}</span>
            ` : `<span style="color:var(--dim)">Premise notes</span>`}
          </div>
        </div>
      </div>

      <div id="codexGraphWrap" hidden style="padding-bottom:44px">
        <div class="graph-box">
          <canvas id="codexGraphCanvas"></canvas>
          <div class="graph-hint">Hover a node to trace wikilinks · Click any node to open its entry</div>
        </div>
      </div>

      <div class="codex-layout" id="codexReadWrap">
        <aside class="panel codex-sidebar" id="codexSidebar"></aside>
        <section class="panel codex-doc" id="codexDoc"></section>
      </div>
    </div>
  `;

  const sidebarEl = document.getElementById('codexSidebar');
  const docEl = document.getElementById('codexDoc');
  const graphWrap = document.getElementById('codexGraphWrap');
  const readWrap = document.getElementById('codexReadWrap');

  function isShielded(entry) {
    return shield.enabled && entry.revealedIn && entry.revealedIn > shield.upTo;
  }

  function renderSidebar() {
    const q = searchQ.toLowerCase();
    let html = `<a class="codex-item${!activeEntry ? ' on' : ''}" href="#/lore/${book.key}"><span>All Entries</span><span>${entries.length}</span></a>`;
    for (const [secName, list] of Object.entries(sections)) {
      const filtered = q ? list.filter(e => e.title.toLowerCase().includes(q) || secName.toLowerCase().includes(q)) : list;
      if (!filtered.length) continue;
      html += `<div class="codex-sec-h">${esc(secName)}</div>`;
      html += filtered.map(e => {
        const sh = isShielded(e);
        return `
          <a class="codex-item${activeEntry?.slug === e.slug ? ' on' : ''}${sh ? ' shielded' : ''}" href="#/lore/${book.key}/${e.slug}">
            <span>${esc(e.title)}</span>
            ${sh ? `<span class="badge">Ch.${e.revealedIn}</span>` : (e.status ? `<span class="badge ${esc(e.status)}">${esc(e.status)}</span>` : '')}
          </a>
        `;
      }).join('');
    }
    sidebarEl.innerHTML = html;
  }

  function renderDocument(forceReveal = false) {
    if (!activeEntry) {
      docEl.innerHTML = `
        <div class="crumb" style="font-size:.8rem;color:var(--dim);margin-bottom:6px">${esc(book.short)}</div>
        <h1>Lore Index</h1>
        <p style="color:var(--dim);margin-bottom:20px">Only what the fiction has revealed. Everything still undecided, spoilered, or contradictory remains in the author's private workspace.</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px">
          ${entries.map(e => {
            const sh = isShielded(e);
            return `
              <a class="chap-card" href="#/lore/${book.key}/${e.slug}" style="flex-direction:column;align-items:flex-start;gap:6px">
                <div style="display:flex;width:100%;justify-content:space-between;gap:8px;align-items:center">
                  <strong style="font-size:.94rem">${esc(e.title)}</strong>
                  ${e.status ? `<span class="badge ${esc(e.status)}">${esc(e.status)}</span>` : ''}
                </div>
                <div style="font-size:.75rem;color:var(--dim)">${esc(e.section)} · ${e.words.toLocaleString()} w</div>
                <div style="font-size:.78rem;color:var(--ink-2);line-height:1.45">${sh ? `🔒 Masked until Chapter ${e.revealedIn}` : esc(e.summary.slice(0, 110))}</div>
              </a>
            `;
          }).join('')}
        </div>
      `;
      return;
    }

    if (isShielded(activeEntry) && !forceReveal) {
      docEl.innerHTML = `
        <div style="text-align:center;padding:42px 16px">
          <div class="eyebrow">Spoiler Shield Active</div>
          <h1>${esc(activeEntry.title)}</h1>
          <p style="color:var(--dim);max-width:46ch;margin:0 auto 20px">
            This entry is first revealed in <strong>Chapter ${activeEntry.revealedIn}</strong>, and your Spoiler Shield is set to Chapter ${shield.upTo}.
          </p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn primary" id="revealEntryBtn">Reveal Entry Anyway</button>
            <a class="btn ghost" href="#/read/${book.key}/${activeEntry.revealedIn}">Jump to Chapter ${activeEntry.revealedIn}</a>
          </div>
        </div>
      `;
      document.getElementById('revealEntryBtn')?.addEventListener('click', () => renderDocument(true));
      return;
    }

    const tocHtml = activeEntry.toc?.length ? `
      <div style="padding:14px 18px;border-radius:10px;border:1px solid var(--line-soft);background:rgba(255,255,255,0.03);margin:16px 0 24px">
        <div style="font-size:.7rem;letter-spacing:.14em;text-transform:uppercase;color:var(--accent-2);margin-bottom:8px">On this page</div>
        ${activeEntry.toc.map(t => `<div style="font-size:.86rem;padding:2px 0"><a href="javascript:void(0)" data-scroll-id="${esc(t.id)}">${esc(t.label)}</a></div>`).join('')}
      </div>
    ` : '';

    const chipsHtml = activeEntry.appearsIn?.length ? `
      <div style="margin-top:28px;padding-top:18px;border-top:1px solid var(--line-soft)">
        <div style="font-size:.74rem;text-transform:uppercase;letter-spacing:.12em;color:var(--dim)">Appears in Chapters</div>
        <div class="chchips">
          ${activeEntry.appearsIn.map(n => `<a class="chchip" href="#/read/${book.key}/${n}">${n}</a>`).join('')}
        </div>
      </div>
    ` : '';

    docEl.innerHTML = `
      <div style="font-size:.8rem;color:var(--dim);margin-bottom:6px">${esc(book.short)} · ${esc(activeEntry.section)}</div>
      <h1>${esc(activeEntry.title)}</h1>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:16px">
        ${activeEntry.status ? `<span class="badge ${esc(activeEntry.status)}">${esc(activeEntry.status)}</span>` : ''}
        <span style="font-size:.78rem;color:var(--faint)">${activeEntry.words.toLocaleString()} words</span>
        ${activeEntry.revealedIn ? `<span style="font-size:.78rem;color:var(--dim)">· First revealed Ch. ${activeEntry.revealedIn}</span>` : ''}
      </div>
      ${tocHtml}
      <div class="codex-prose">${activeEntry.html}</div>
      ${chipsHtml}
      ${commentsHtml(`${book.key}:lore:${activeEntry.slug}`, book.key, `Discussion — ${activeEntry.title}`)}
    `;

    docEl.querySelectorAll('[data-scroll-id]').forEach(a => {
      a.addEventListener('click', () => {
        const target = docEl.querySelector(`#${CSS.escape(a.getAttribute('data-scroll-id'))}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    mountComments();
  }

  renderSidebar();
  renderDocument();

  document.getElementById('codexFilter')?.addEventListener('input', e => {
    searchQ = e.target.value.trim();
    renderSidebar();
  });

  const shieldToggle = document.getElementById('shieldToggle');
  const shieldRange = document.getElementById('shieldRange');
  const shieldLbl = document.getElementById('shieldLbl');

  function updateShield() {
    shield = {
      enabled: !!shieldToggle.checked,
      upTo: shieldRange ? Number(shieldRange.value) : maxCh
    };
    saveSpoilerShield(book.key, shield);
    if (shieldRange) shieldRange.disabled = !shield.enabled;
    if (shieldLbl) shieldLbl.textContent = shield.enabled ? `Up to Ch. ${shield.upTo}` : 'All public entries visible';
    renderSidebar();
    renderDocument();
  }
  shieldToggle?.addEventListener('change', updateShield);
  shieldRange?.addEventListener('input', updateShield);

  document.getElementById('codexViewSeg')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-cv]');
    if (!btn) return;
    viewMode = btn.getAttribute('data-cv');
    document.querySelectorAll('#codexViewSeg button').forEach(b => b.classList.toggle('on', b === btn));
    graphWrap.hidden = viewMode !== 'graph';
    readWrap.style.display = viewMode === 'graph' ? 'none' : '';
    if (viewMode === 'graph') {
      drawConstellationGraph(document.getElementById('codexGraphCanvas'), entries, book.key, book.accent);
    }
  });
}
