// Author Command Center (#/admin) — Chapter Studio (Add/Edit/Delete + Illustration),
// Moderation Queue, Newsletter Subscribers & Gazette JSON Builder.

import { esc, toast } from '../components.js';
import { getLibrary, getBookChapters, invalidateBookCache } from '../state.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { getAuthContext, openAuthModal, censorObsceneText } from '../community.js';

function htmlToEditableText(html) {
  if (!html) return '';
  const div = document.createElement('div');
  div.innerHTML = html;
  const parts = [];
  div.childNodes.forEach(node => {
    if (node.nodeType === 3) {
      const t = node.textContent.trim();
      if (t) parts.push(t);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();

    // A chapter figure would otherwise vanish on the round trip: this function strips
    // every tag, so the <figure> would come back as an empty string and be dropped.
    // Save it as a plain-text marker the author can see, move, or delete, and let
    // editableTextToHtml turn it back into a figure. Same syntax the manuscripts use.
    if (tag === 'figure' || node.classList?.contains('ch-fig')) {
      const img = node.querySelector('img');
      // Keep the full src, not just the filename: built figures point at
      // assets/<book>/<file>, and dropping the directory would break the image
      // when the marker is turned back into HTML.
      const src = img?.getAttribute('src') || '';
      if (src) parts.push(`[image: ${src}]`);
      return;
    }

    if (tag === 'hr') { parts.push('***'); return; }
    let inner = node.innerHTML
      .replace(/<strong>([\s\S]*?)<\/strong>/gi, '**$1**')
      .replace(/<b>([\s\S]*?)<\/b>/gi, '**$1**')
      .replace(/<em>([\s\S]*?)<\/em>/gi, '*$1*')
      .replace(/<i>([\s\S]*?)<\/i>/gi, '*$1*')
      .replace(/<[^>]+>/g, '');
    const tmp = document.createElement('textarea');
    tmp.innerHTML = inner;
    inner = tmp.value.trim();
    if (!inner) return;
    if (tag === 'blockquote') parts.push(`> ${inner}`);
    else if (tag === 'h2' || tag === 'h3') parts.push(`## ${inner}`);
    else parts.push(inner);
  });
  return parts.join('\n\n');
}

function bookKeyOfEditor() {
  // Read straight from the DOM so editableTextToHtml stays a pure function of its input.
  // Falls back to the first book key if the Studio isn't mounted (e.g. preview render).
  return document.getElementById('admBookSel')?.value || 'atth';
}

function editableTextToHtml(raw) {
  const blocks = String(raw || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const inlineFmt = s => esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return blocks.map(b => {
    if (b === '***' || b === '---') return '<hr>';

    // Round-trip the figure marker that htmlToEditableText emits. Without this a chapter
    // opened for editing and saved again would come back with the illustration gone.
    const fig = b.match(/^\[image:\s*([^\]]+?)\s*\]$/i);
    if (fig) {
      // Accept either a bare filename (manuscript style) or a full src that already
      // carries the assets/<book>/ prefix (what htmlToEditableText emits). Prefixing a
      // bare filename keeps a hand-typed marker working without a path.
      let src = fig[1];
      if (!src.includes('/')) src = `assets/${bookKeyOfEditor()}/${src}`;
      const stem = src.split('/').pop().replace(/\.[^.]+$/, '');
      return `<figure class="ch-fig"><img src="${esc(src)}" alt="${esc(stem)}"><figcaption>${esc(stem)}</figcaption></figure>`;
    }

    if (b.startsWith('## ')) return `<h2>${inlineFmt(b.slice(3))}</h2>`;
    if (b.startsWith('> ')) return `<blockquote><p>${inlineFmt(b.slice(2))}</p></blockquote>`;
    return `<p>${inlineFmt(b).replace(/\n/g, '<br>')}</p>`;
  }).join('');
}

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
            Sign in with an account holding the <code>author</code> or <code>moderator</code> role in Supabase to access chapter publishing, moderation, and subscriber tools.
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

  const lib = await getLibrary();
  const books = lib.books || [];

  main.innerHTML = `
    <div class="wrap" style="padding:28px 24px 60px;max-width:1100px">
      <div class="eyebrow">Author Role Verified (${esc(ctx.role)})</div>
      <h1 class="display" style="font-size:clamp(1.8rem,3.4vw,2.5rem);margin:0 0 18px">Author Command Center</h1>

      <!-- Chapter Studio -->
      <section class="panel" style="padding:22px;margin-bottom:18px">
        <div class="sec-head" style="margin-bottom:14px">
          <h2 style="font-size:1.3rem">Chapter Studio (Add, Edit, Delete &amp; Illustration)</h2>
          <span class="count" id="admChStats">0 words · ~1 min read</span>
        </div>

        <div class="adm-studio-top">
          <label class="auth-field">
            <span>Novel</span>
            <select id="admBookSel">
              ${books.map(b => `<option value="${esc(b.key)}">${esc(b.title)}</option>`).join('')}
            </select>
          </label>
          <label class="auth-field">
            <span>Chapter</span>
            <select id="admChSel"><option value="__new__">+ New Chapter</option></select>
          </label>
          <label class="auth-field">
            <span>Chapter #</span>
            <input type="number" id="admChNum" min="0" step="1" value="1">
          </label>
        </div>

        <label class="auth-field" style="margin-top:10px">
          <span>Chapter Title</span>
          <input type="text" id="admChTitle" maxlength="160" placeholder="Enter chapter title…">
        </label>
        <label class="cmt-spoiler-chk" style="margin-top:8px">
          <input type="checkbox" id="admChAdvance">
          <span>Mark as Advance / Early-Access Chapter (2-chapter ⚠ Error-role preview)</span>
        </label>

        <!-- Chapter Illustration Upload -->
        <div class="adm-illus-box">
          <div class="adm-illus-controls">
            <input type="file" id="admIllusFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
            <button type="button" class="btn-sm ghost" id="admIllusPick">🖼 Upload Chapter Illustration</button>
            <button type="button" class="btn-sm ghost" id="admIllusClear" hidden>✕ Remove Image</button>
            <span class="muted" style="font-size:.76rem" id="admIllusStatus">Optional artwork shown at the end of the chapter (max 5 MB)</span>
          </div>
          <div class="adm-illus-prev" id="admIllusPrev" hidden>
            <img id="admIllusImg" src="" alt="Chapter illustration preview">
          </div>
        </div>

        <!-- Formatting Toolbar -->
        <div class="adm-toolbar" role="toolbar" aria-label="Chapter formatting tools">
          <button type="button" class="btn-sm ghost" data-fmt="bold" title="Bold"><strong>B</strong></button>
          <button type="button" class="btn-sm ghost" data-fmt="italic" title="Italic"><em>I</em></button>
          <button type="button" class="btn-sm ghost" data-fmt="quote" title="Blockquote">❝ Quote</button>
          <button type="button" class="btn-sm ghost" data-fmt="heading" title="Section heading">H2</button>
          <button type="button" class="btn-sm ghost" data-fmt="break" title="Scene break">*** Break</button>
          <button type="button" class="btn-sm ghost" id="admPreviewBtn" style="margin-left:auto">👁 Preview</button>
        </div>

        <textarea id="admChBody" class="adm-editor" rows="12" placeholder="Write your chapter here… Separate paragraphs with a blank line. Use **bold**, *italic*, > quote, ## heading, or *** for scene breaks."></textarea>
        <div id="admChPreview" class="prose adm-preview" hidden></div>

        <div class="adm-studio-actions">
          <button type="button" class="btn primary" id="admSaveCh">Save / Publish Chapter</button>
          <button type="button" class="btn ghost" id="admDelCh" hidden style="color:#f0a1b1">Delete Chapter</button>
          <a class="btn ghost" id="admOpenReader" href="#/book/chronicles" style="margin-left:auto">Open in Reader →</a>
        </div>
      </section>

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

  // Mutable so refreshToken() can replace a stale token before a write.
  let sessionToken = ctx.session?.access_token || '';
  const headers = {
    apikey: ctx.key,
    Authorization: `Bearer ${sessionToken}`,
    'Content-Type': 'application/json'
  };

  // Re-resolve the session through getAuthContext, which calls ensureFreshSession and
  // will exchange an expired token for a new one. This app talks to Supabase with raw
  // fetch (no supabase-js), so window.supabase does not exist — an earlier version of this
  // guard checked for it and therefore silently did nothing.
  async function refreshToken() {
    try {
      const fresh = await getAuthContext();
      const t = fresh?.session?.access_token;
      if (t) {
        sessionToken = t;
        headers.Authorization = `Bearer ${t}`;
        return true;
      }
      return false;
    } catch {
      return !!sessionToken;
    }
  }

  // ---------- Chapter Studio Logic ----------
  const bookSel = document.getElementById('admBookSel');
  const chSel = document.getElementById('admChSel');
  const chNumIn = document.getElementById('admChNum');
  const chTitleIn = document.getElementById('admChTitle');
  const chAdvIn = document.getElementById('admChAdvance');
  const chBodyIn = document.getElementById('admChBody');
  const chPreview = document.getElementById('admChPreview');
  const chStats = document.getElementById('admChStats');
  const delChBtn = document.getElementById('admDelCh');
  const openReaderA = document.getElementById('admOpenReader');
  const illusFile = document.getElementById('admIllusFile');
  const illusPick = document.getElementById('admIllusPick');
  const illusClear = document.getElementById('admIllusClear');
  const illusPrev = document.getElementById('admIllusPrev');
  const illusImg = document.getElementById('admIllusImg');
  const illusStatus = document.getElementById('admIllusStatus');

  let currentChapters = [];
  let currentIllustrationUrl = '';
  let previewMode = false;

  function setIllus(url) {
    currentIllustrationUrl = url || '';
    if (currentIllustrationUrl) {
      illusImg.src = currentIllustrationUrl;
      illusPrev.hidden = false;
      illusClear.hidden = false;
      illusStatus.textContent = 'Illustration attached';
    } else {
      illusImg.removeAttribute('src');
      illusPrev.hidden = true;
      illusClear.hidden = true;
      illusStatus.textContent = 'Optional artwork shown at the end of the chapter (max 5 MB)';
    }
  }

  function updateEditorStats() {
    const words = (chBodyIn.value || '').trim().split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 220));
    chStats.textContent = `${words.toLocaleString()} words · ~${mins} min read`;
    return { words, mins };
  }

  async function loadBookForStudio(bookKey) {
    const data = await getBookChapters(bookKey).catch(() => ({ chapters: [] }));
    currentChapters = data.chapters || [];
    chSel.innerHTML = `<option value="__new__">+ New Chapter</option>` +
      currentChapters.map(c => `<option value="${c.n}">Ch. ${c.n}: ${esc(c.title)}</option>`).join('');
    loadChapterIntoEditor('__new__');
  }

  function loadChapterIntoEditor(val) {
    const bookKey = bookSel.value;
    if (val === '__new__') {
      const nextNum = currentChapters.length ? Math.max(...currentChapters.map(c => Number(c.n))) + 1 : 1;
      chNumIn.value = String(nextNum);
      chTitleIn.value = '';
      if (chAdvIn) chAdvIn.checked = false;
      chBodyIn.value = '';
      setIllus('');
      delChBtn.hidden = true;
      openReaderA.href = `#/book/${bookKey}`;
    } else {
      const n = Number(val);
      const ch = currentChapters.find(c => Number(c.n) === n);
      if (ch) {
        chNumIn.value = String(ch.n);
        chTitleIn.value = ch.title || '';
        if (chAdvIn) chAdvIn.checked = !!ch.isAdvance;
        chBodyIn.value = htmlToEditableText(ch.html || '');
        setIllus(ch.illustration_url || '');
        delChBtn.hidden = false;
        openReaderA.href = `#/read/${bookKey}/${ch.n}`;
      }
    }
    if (previewMode) {
      chPreview.innerHTML = editableTextToHtml(chBodyIn.value);
    }
    updateEditorStats();
  }

  bookSel.addEventListener('change', () => loadBookForStudio(bookSel.value));
  chSel.addEventListener('change', () => loadChapterIntoEditor(chSel.value));
  chBodyIn.addEventListener('input', updateEditorStats);

  // Formatting buttons
  document.querySelectorAll('.adm-toolbar [data-fmt]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-fmt');
      const s = chBodyIn.selectionStart ?? chBodyIn.value.length;
      const e = chBodyIn.selectionEnd ?? chBodyIn.value.length;
      const sel = chBodyIn.value.slice(s, e) || 'text';
      let ins = sel;
      if (mode === 'bold') ins = `**${sel}**`;
      else if (mode === 'italic') ins = `*${sel}*`;
      else if (mode === 'quote') ins = `\n> ${sel}\n`;
      else if (mode === 'heading') ins = `\n## ${sel}\n`;
      else if (mode === 'break') ins = `\n\n***\n\n`;
      chBodyIn.value = chBodyIn.value.slice(0, s) + ins + chBodyIn.value.slice(e);
      chBodyIn.focus();
      updateEditorStats();
    });
  });

  document.getElementById('admPreviewBtn')?.addEventListener('click', e => {
    previewMode = !previewMode;
    chBodyIn.hidden = previewMode;
    chPreview.hidden = !previewMode;
    if (previewMode) chPreview.innerHTML = editableTextToHtml(chBodyIn.value);
    e.currentTarget.textContent = previewMode ? '✎ Edit' : '👁 Preview';
  });

  // Chapter Illustration upload
  illusPick.addEventListener('click', () => illusFile.click());
  illusClear.addEventListener('click', () => setIllus(''));
  illusFile.addEventListener('change', async () => {
    const file = illusFile.files?.[0];
    illusFile.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast('Illustration must be 5 MB or smaller'); return; }
    illusPick.disabled = true;
    illusPick.textContent = 'Uploading…';
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${encodeURIComponent(bookSel.value)}/ch-${Number(chNumIn.value || 1)}-${Date.now()}.${ext}`;
      const up = await fetch(`${ctx.url}/storage/v1/object/illustrations/${path}`, {
        method: 'POST',
        headers: {
          apikey: ctx.key,
          Authorization: `Bearer ${sessionToken}`,
          'x-upsert': 'true',
          'Content-Type': file.type || 'image/jpeg'
        },
        body: file
      });
      if (!up.ok) {
        const d = await up.json().catch(() => ({}));
        throw new Error(d?.message || 'Upload failed — ensure illustrations bucket exists.');
      }
      const pubUrl = `${ctx.url}/storage/v1/object/public/illustrations/${path}`;
      setIllus(pubUrl);
      toast('Illustration uploaded');
    } catch (err) {
      toast(err.message);
    } finally {
      illusPick.disabled = false;
      illusPick.textContent = '🖼 Upload Chapter Illustration';
    }
  });

  // Save / Publish Chapter
  document.getElementById('admSaveCh')?.addEventListener('click', async e => {
    const btn = e.currentTarget;
    const bookKey = bookSel.value;
    const chNum = Number(chNumIn.value);
    const rawTitle = chTitleIn.value.trim();
    if (!rawTitle || Number.isNaN(chNum) || chNum < 0) {
      toast('Please enter a valid chapter number and title.');
      return;
    }
    const title = chAdvIn?.checked ? `[ADVANCE] ${rawTitle}` : rawTitle;
    const { words, mins } = updateEditorStats();
    const bodyHtml = editableTextToHtml(chBodyIn.value);

    // Verify the token before writing. An expired access_token makes PostgREST see an anon
    // request, so the insert fails with a generic RLS violation that looks like a policy bug
    // when it is really just a stale session.
    if (!(await refreshToken())) {
      toast('You are signed out. Sign in again, then retry the save.');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const res = await fetch(`${ctx.url}/rest/v1/chapters?on_conflict=book_key,chapter_num`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          book_key: bookKey,
          chapter_num: chNum,
          title,
          body_html: bodyHtml,
          illustration_url: currentIllustrationUrl,
          words,
          read_mins: mins,
          updated_at: new Date().toISOString()
        })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        const detail = [d?.code, d?.message, d?.hint, d?.details].filter(Boolean).join(' · ');

        // 42501 on an authenticated save almost always means Supabase accepted the token but
        // the profile row the policy reads is missing or not visible. The policy needs a
        // public.profiles row whose id equals auth.uid(); if OAuth created an auth user
        // without that row, every write fails with a bare RLS error and no clue why.
        // Ask auth directly what it thinks our id is, so the message can name it.
        let diag = '';
        if (d?.code === '42501') {
          try {
            const who = await fetch(`${ctx.url}/auth/v1/user`, {
              headers: { apikey: ctx.anonKey || ctx.key, Authorization: `Bearer ${sessionToken}` }
            }).then(r => r.ok ? r.json() : null);
            if (who?.id) {
              diag = ` Signed in as ${who.email || who.id} (uid ${who.id}).`;
              diag += ' If that uid has no row in public.profiles, the author policy cannot match.';
            } else {
              diag = ' The access token was rejected by auth — you are effectively signed out.';
            }
          } catch { /* diagnostics only */ }
        }
        throw new Error(`Save failed (HTTP ${res.status})${detail ? ': ' + detail : ''}${diag}`);
      }
      invalidateBookCache(bookKey);
      await loadBookForStudio(bookKey);
      chSel.value = String(chNum);
      loadChapterIntoEditor(String(chNum));
      toast(`Chapter ${chNum} published!`);
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save / Publish Chapter';
    }
  });

  // Delete Chapter (uses __DELETED__ tombstone so static JSON chapters also hide cleanly)
  delChBtn.addEventListener('click', async () => {
    const bookKey = bookSel.value;
    const chNum = Number(chNumIn.value);
    if (!confirm(`Delete Chapter ${chNum} from ${bookKey}?`)) return;
    try {
      const res = await fetch(`${ctx.url}/rest/v1/chapters?on_conflict=book_key,chapter_num`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({
          book_key: bookKey,
          chapter_num: chNum,
          title: '__DELETED__',
          body_html: '',
          illustration_url: '',
          words: 0,
          read_mins: 1
        })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        const detail = [d?.code, d?.message].filter(Boolean).join(' · ');
        throw new Error(`Delete failed (HTTP ${res.status})${detail ? ': ' + detail : ''}`);
      }
      invalidateBookCache(bookKey);
      await loadBookForStudio(bookKey);
      toast(`Chapter ${chNum} deleted`);
    } catch (err) {
      toast(err.message);
    }
  });

  // Honour ?book=<key>&ch=<n> so the "Edit chapter" strip in the reader lands on the
  // exact chapter being read, instead of dumping the author at whatever chapter was
  // selected last.
  const qs = new URLSearchParams((location.hash.split('?')[1]) || '');
  const wantBook = qs.get('book');
  const wantCh = qs.get('ch');
  if (wantBook && [...bookSel.options].some(o => o.value === wantBook)) {
    bookSel.value = wantBook;
  }

  await loadBookForStudio(bookSel.value);

  if (wantCh && [...chSel.options].some(o => o.value === String(wantCh))) {
    chSel.value = String(wantCh);
    chSel.dispatchEvent(new Event('change'));
  }

  // ---------- Comments Queue ----------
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

  // ---------- Newsletter Subscribers ----------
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

  // ---------- Gazette JSON Builder ----------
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
