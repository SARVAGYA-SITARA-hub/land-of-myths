// Author Command Center (#/admin) — Moderation Queue, Newsletter & Gazette Helper.

import { esc, toast } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { getAuthContext, openAuthModal, censorObsceneText } from '../community.js';

export async function renderAdmin() {
  setWorldTheme('site');
  highlightRail('admin');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'Author Command Center' }
  ]);
  document.title = 'Author Command Center — Land of Myths';

  const main = document.getElementById('appMain');
  const ctx = await getAuthContext();
  const isAuth = !!(ctx.session?.user && (ctx.role === 'author' || ctx.role === 'moderator'));

  if (!isAuth) {
    main.innerHTML = `
      <div class="wrap" style="padding:48px 24px;max-width:640px">
        <div class="panel" style="padding:28px">
          <div class="eyebrow" style="margin-bottom:6px">Restricted</div>
          <h1 class="display" style="font-size:1.75rem;margin:0 0 10px">Author Command Center</h1>
          <p style="color:var(--dim);margin:0 0 18px">
            Sign in with an account holding the <code>author</code> or <code>moderator</code> role in Supabase to access moderation and subscriber tools.
          </p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn primary" id="adminSignBtn">Sign in</button>
            <a class="btn ghost" href="#/">Return Home</a>
          </div>
        </div>
      </div>
    `;
    document.getElementById('adminSignBtn')?.addEventListener('click', () => openAuthModal('signin'));
    return;
  }

  main.innerHTML = `
    <div class="wrap" style="padding:28px 24px 60px;max-width:1080px">
      <div class="eyebrow">Author Role Verified (${esc(ctx.role)})</div>
      <h1 class="display" style="font-size:clamp(1.8rem,3.4vw,2.5rem);margin:0 0 18px">Author Command Center</h1>

      <div class="admin-grid">
        <section class="panel" style="padding:20px">
          <div class="sec-head" style="margin-bottom:14px">
            <h2 style="font-size:1.25rem">Recent Comments Queue</h2>
            <span class="count" id="admCmtCount">Loading…</span>
          </div>
          <div id="admCmtList" class="adm-list"></div>
        </section>

        <section class="panel" style="padding:20px">
          <div class="sec-head" style="margin-bottom:14px">
            <h2 style="font-size:1.25rem">Newsletter Subscribers</h2>
            <span class="count" id="admSubCount">Loading…</span>
          </div>
          <p style="font-size:.84rem;color:var(--dim);margin:0 0 12px">Protected by Supabase RLS (author/moderator access only).</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
            <button type="button" class="btn-sm primary" id="admCopyCsv" disabled>Copy CSV</button>
          </div>
          <div id="admSubList" class="adm-list" style="max-height:260px;overflow-y:auto"></div>
        </section>
      </div>

      <section class="panel" style="padding:20px;margin-top:18px">
        <div class="sec-head" style="margin-bottom:14px">
          <h2 style="font-size:1.25rem">Mythic Gazette Issue JSON Builder</h2>
          <span class="count">Quick-draft a new parody side-story issue</span>
        </div>
        <form id="admGazForm" class="adm-gaz-form">
          <div class="adm-gaz-row">
            <select id="admGazBook">
              <option value="chronicles">Chronicles</option>
              <option value="atth">Against the Heavens</option>
              <option value="killerpetals">Killer Petals</option>
              <option value="alettertogod">A Letter to God</option>
              <option value="childofthemoon">The Child of the Moon</option>
            </select>
            <input type="text" id="admGazNum" placeholder="Issue No. V" required>
            <input type="text" id="admGazDate" placeholder="Dateline" required>
          </div>
          <input type="text" id="admGazHead" placeholder="Parody headline…" required>
          <textarea id="admGazBody" rows="3" placeholder="Lead story paragraph…" required></textarea>
          <button type="submit" class="btn-sm primary">Copy Issue JSON</button>
        </form>
      </section>
    </div>
  `;

  const headers = { apikey: ctx.key, Authorization: `Bearer ${ctx.session.access_token}` };

  // Load Comments
  fetch(`${ctx.url}/rest/v1/comments?select=id,page_id,author_name,body,created_at&order=created_at.desc&limit=40`, { headers })
    .then(r => (r.ok ? r.json() : []))
    .then(rows => {
      const cnt = document.getElementById('admCmtCount');
      const list = document.getElementById('admCmtList');
      if (cnt) cnt.textContent = `${rows.length} recent`;
      if (!list) return;
      if (!rows.length) { list.innerHTML = '<div class="muted">No comments yet.</div>'; return; }
      list.innerHTML = rows.map(c => `
        <div class="adm-item" data-adm-cid="${esc(c.id)}">
          <div style="min-width:0;flex:1">
            <div style="font-size:.78rem;color:var(--accent-2)">
              <strong>${esc(c.author_name)}</strong> · <span class="muted">${esc(c.page_id)}</span>
            </div>
            <div style="font-size:.84rem;color:var(--ink-2);margin-top:3px;word-break:break-word">${esc(censorObsceneText(c.body).text)}</div>
          </div>
          <button type="button" class="btn-sm ghost" data-adm-del="${esc(c.id)}">Delete</button>
        </div>
      `).join('');

      list.addEventListener('click', async e => {
        const btn = e.target.closest('[data-adm-del]');
        if (!btn || !confirm('Delete this comment permanently?')) return;
        const id = btn.getAttribute('data-adm-del');
        const res = await fetch(`${ctx.url}/rest/v1/comments?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers });
        if (res.ok) {
          btn.closest('[data-adm-cid]')?.remove();
          toast('Comment deleted');
        } else {
          toast('Could not delete comment');
        }
      });
    })
    .catch(() => {});

  // Load Subscribers
  let subRows = [];
  fetch(`${ctx.url}/rest/v1/newsletter_subscribers?select=email,source,created_at&order=created_at.desc`, { headers })
    .then(r => (r.ok ? r.json() : []))
    .then(rows => {
      subRows = Array.isArray(rows) ? rows : [];
      const cnt = document.getElementById('admSubCount');
      const list = document.getElementById('admSubList');
      const copyBtn = document.getElementById('admCopyCsv');
      if (cnt) cnt.textContent = `${subRows.length} subscribers`;
      if (copyBtn) copyBtn.disabled = !subRows.length;
      if (!list) return;
      list.innerHTML = subRows.length
        ? subRows.map(s => `<div class="adm-item"><span>${esc(s.email)}</span><span class="muted" style="font-size:.74rem">${esc(s.source || 'site')}</span></div>`).join('')
        : '<div class="muted">No subscribers visible or none yet.</div>';
    })
    .catch(() => {});

  document.getElementById('admCopyCsv')?.addEventListener('click', () => {
    const csv = ['email,source,created_at', ...subRows.map(s => `${s.email},${s.source || ''},${s.created_at || ''}`)].join('\n');
    navigator.clipboard?.writeText(csv).then(() => toast('Subscriber CSV copied'));
  });

  document.getElementById('admGazForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const book = document.getElementById('admGazBook').value;
    const obj = {
      id: `issue-${Date.now()}-${book}`,
      number: document.getElementById('admGazNum').value.trim(),
      date: document.getElementById('admGazDate').value.trim(),
      book,
      bookTitle: document.getElementById('admGazBook').selectedOptions[0].text,
      edition: 'Special Edition',
      weather: 'Clear skies over the Archive',
      headline: document.getElementById('admGazHead').value.trim(),
      subhead: 'Fresh dispatch from the Author Command Center.',
      byline: 'By Sarvagya Sitara',
      lead: [document.getElementById('admGazBody').value.trim()],
      pullQuote: '""',
      loreRefs: [],
      briefs: []
    };
    navigator.clipboard?.writeText(JSON.stringify(obj, null, 2)).then(() => toast('Gazette Issue JSON copied'));
  });
}
