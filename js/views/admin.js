// Author Command Center (#/admin) — Chapter Studio (Add/Edit/Delete + Illustration),
// Moderation Queue, Newsletter Subscribers & Gazette JSON Builder.

import { esc, toast } from '../components.js';
import { getLibrary, getBookChapters, getComicEpisodes, invalidateBookCache } from '../state.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { getAuthContext, openAuthModal, censorObsceneText } from '../community.js';

function isSafeImgSrc(src) {
  const s = String(src || '').trim();
  return /^https?:\/\//i.test(s) || /^assets\//i.test(s);
}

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
    if (tag === 'hr') { parts.push('***'); return; }
    if (tag === 'figure' || tag === 'img') {
      const img = tag === 'img' ? node : node.querySelector('img');
      const src = img?.getAttribute('src') || '';
      if (src) {
        const cap = node.querySelector?.('figcaption')?.textContent?.trim() || img.getAttribute('alt') || '';
        parts.push(`![${cap}](${src})`);
        return;
      }
    }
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

function escProse(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toSmartTypography(text) {
  return String(text || '')
    .replace(/---/g, '—')
    .replace(/--/g, '—')
    .replace(/(^|[\s(\[—])"(?=\S)/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(\[—“])'(?=\S)/g, '$1‘')
    .replace(/'/g, '’');
}

function editableTextToHtml(raw) {
  const blocks = String(raw || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const inlineFmt = s => escProse(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return blocks.map(b => {
    if (b === '***' || b === '---') return '<hr>';
    const imgMatch = b.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgMatch && isSafeImgSrc(imgMatch[2])) {
      const cap = imgMatch[1].trim();
      const src = esc(imgMatch[2].trim());
      return `<figure class="prose-illus"><img src="${src}" alt="${esc(cap || 'Chapter illustration')}" loading="lazy">${cap ? `<figcaption>${escProse(cap)}</figcaption>` : ''}</figure>`;
    }
    if (b.startsWith('## ')) return `<h2>${inlineFmt(b.slice(3))}</h2>`;
    if (b.startsWith('> ')) {
      const qBody = b.split('\n').map(l => l.replace(/^>\s?/, '')).join('\n');
      return `<blockquote><p>${inlineFmt(qBody).replace(/\n/g, '<br>')}</p></blockquote>`;
    }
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
            <span class="muted" style="font-size:.76rem" id="admIllusStatus">Optional artwork shown at the top of the chapter (max 5 MB)</span>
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
          <button type="button" class="btn-sm ghost" id="admSmartQuotesBtn" title="Convert straight quotes &amp; -- to curly quotes &amp; em-dashes">“ ” Smart Quotes</button>
          <input type="file" id="admImportFile" accept=".txt,.md,.markdown,text/plain,text/markdown" hidden>
          <button type="button" class="btn-sm ghost" id="admImportBtn" title="Import chapter text from .txt or .md file">📄 Import .txt/.md</button>
          <input type="file" id="admInlineImgFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
          <button type="button" class="btn-sm ghost" id="admInlineImgBtn" title="Upload &amp; insert inline illustration at cursor">🖼+ Inline Art</button>
          <button type="button" class="btn-sm ghost" id="admPreviewBtn" style="margin-left:auto">👁 Preview</button>
        </div>

        <textarea id="admChBody" class="adm-editor" rows="12" placeholder="Write your chapter here… Separate paragraphs with a blank line. Use **bold**, *italic*, > quote, ## heading, *** for scene breaks, or ![caption](url) for inline art."></textarea>
        <div id="admChPreview" class="prose adm-preview" hidden></div>

        <div class="adm-studio-actions">
          <button type="button" class="btn primary" id="admSaveCh">Save / Publish Chapter</button>
          <button type="button" class="btn ghost" id="admExportJson" title="Download clean JSON for data/books/">⬇ Export Book JSON</button>
          <button type="button" class="btn ghost" id="admDelCh" hidden style="color:#f0a1b1">Delete Chapter</button>
          <a class="btn ghost" id="admOpenReader" href="#/book/chronicles" style="margin-left:auto">Open in Reader →</a>
        </div>
      </section>

      <!-- Art Atelier Studio -->
      <section class="panel" style="padding:22px;margin-bottom:18px">
        <div class="sec-head" style="margin-bottom:14px">
          <h2 style="font-size:1.3rem">Art Atelier Studio (Upload Gallery Illustrations)</h2>
          <span class="count" id="admPlateCount">Loading…</span>
        </div>
        <div class="adm-studio-top" style="grid-template-columns:1fr 1.6fr auto">
          <label class="auth-field">
            <span>World / Novel</span>
            <select id="admPlateBook">
              ${books.map(b => `<option value="${esc(b.key)}">${esc(b.short || b.title)}</option>`).join('')}
            </select>
          </label>
          <label class="auth-field">
            <span>Plate Caption</span>
            <input type="text" id="admPlateCaption" maxlength="200" placeholder="e.g. Arin Valen in the Archive…">
          </label>
          <div style="display:flex;align-items:flex-end">
            <input type="file" id="admPlateFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
            <button type="button" class="btn primary" id="admPlateUploadBtn">🖼 Upload to Atelier</button>
          </div>
        </div>
        <div id="admPlateList" class="adm-list" style="margin-top:14px;max-height:260px;overflow-y:auto"></div>
      </section>

      <!-- Comic Studio -->
      <section class="panel" style="padding:22px;margin-bottom:18px">
        <div class="sec-head" style="margin-bottom:14px">
          <h2 style="font-size:1.3rem">Comic Studio (Post &amp; Manage Visual Episodes)</h2>
          <span class="count" id="admComicCount">Loading…</span>
        </div>
        <div class="adm-studio-top">
          <label class="auth-field">
            <span>World / Series</span>
            <select id="admComicBook">
              ${books.map(b => `<option value="${esc(b.key)}">${esc(b.short || b.title)}</option>`).join('')}
              <option value="standalone">Standalone Comic</option>
            </select>
          </label>
          <label class="auth-field">
            <span>Episode</span>
            <select id="admComicSel"><option value="__new__">+ New Episode</option></select>
          </label>
          <label class="auth-field">
            <span>Episode #</span>
            <input type="number" id="admComicNum" min="0" step="1" value="1">
          </label>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1.2fr;gap:10px;margin-top:10px">
          <label class="auth-field">
            <span>Episode Title</span>
            <input type="text" id="admComicTitle" maxlength="200" placeholder="Enter comic episode title…">
          </label>
          <label class="auth-field">
            <span>Short Summary (optional)</span>
            <input type="text" id="admComicSummary" maxlength="260" placeholder="Brief hook for Readers who prefer comics…">
          </label>
        </div>
        <div class="adm-illus-box" style="margin-top:12px">
          <div class="adm-illus-controls">
            <input type="file" id="admComicFiles" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
            <button type="button" class="btn-sm ghost" id="admComicPick">◫ Add Comic Pages / Panels (Multi-select)</button>
            <span class="muted" style="font-size:.76rem" id="admComicPageStatus">Upload 1 or more panels in reading order (max 5 MB each)</span>
          </div>
          <div id="admComicPages" class="adm-comic-pages"></div>
        </div>
        <div class="adm-studio-actions">
          <button type="button" class="btn primary" id="admSaveComic">Publish Comic Episode</button>
          <button type="button" class="btn ghost" id="admDelComic" hidden style="color:#f0a1b1">Delete Episode</button>
          <a class="btn ghost" id="admOpenComics" href="#/comics" style="margin-left:auto">Open Comics Hub →</a>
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
          <input type="text" id="admGazQuote" placeholder="Optional pull quote…">
          <textarea id="admGazBody" rows="3" placeholder="Lead story paragraph…" required></textarea>
          <button type="submit" class="btn-sm primary">Copy Issue JSON</button>
        </form>
      </section>
    </div>
  `;

  const headers = {
    apikey: ctx.key,
    Authorization: `Bearer ${ctx.session.access_token}`,
    'Content-Type': 'application/json'
  };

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
      illusStatus.textContent = 'Optional artwork shown at the top of the chapter (max 5 MB)';
    }
  }

  function draftKey(bookKey, chVal) {
    return `lom-adm-draft-${bookKey}-${chVal}`;
  }

  function saveDraft() {
    try {
      const key = draftKey(bookSel.value, chSel.value);
      localStorage.setItem(key, JSON.stringify({
        num: chNumIn.value,
        title: chTitleIn.value,
        adv: !!chAdvIn?.checked,
        body: chBodyIn.value,
        illus: currentIllustrationUrl,
        at: Date.now()
      }));
    } catch {}
  }

  function clearDraft(bookKey = bookSel.value, chVal = chSel.value) {
    try { localStorage.removeItem(draftKey(bookKey, chVal)); } catch {}
  }

  function updateEditorStats(draftNote = '') {
    const raw = chBodyIn.value || '';
    const words = raw.trim().split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 220));
    chStats.textContent = `${words.toLocaleString()} words · ${raw.length.toLocaleString()} chars · ~${mins} min read${draftNote ? ` · ${draftNote}` : ''}`;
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
    let note = '';
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey(bookKey, val)) || 'null');
      if (saved && (saved.body || saved.title)) {
        chNumIn.value = saved.num ?? chNumIn.value;
        chTitleIn.value = saved.title ?? chTitleIn.value;
        if (chAdvIn && typeof saved.adv === 'boolean') chAdvIn.checked = saved.adv;
        chBodyIn.value = saved.body ?? chBodyIn.value;
        if (saved.illus !== undefined) setIllus(saved.illus);
        note = 'Draft restored';
      }
    } catch {}
    if (previewMode) {
      chPreview.innerHTML = editableTextToHtml(chBodyIn.value);
    }
    updateEditorStats(note);
  }

  bookSel.addEventListener('change', () => loadBookForStudio(bookSel.value));
  chSel.addEventListener('change', () => loadChapterIntoEditor(chSel.value));
  const onEditorInput = () => { saveDraft(); updateEditorStats('Draft saved'); };
  chBodyIn.addEventListener('input', onEditorInput);
  chTitleIn.addEventListener('input', onEditorInput);
  chNumIn.addEventListener('input', onEditorInput);
  chAdvIn?.addEventListener('change', onEditorInput);

  // Smart Quotes & Em-Dashes
  document.getElementById('admSmartQuotesBtn')?.addEventListener('click', () => {
    const s = chBodyIn.selectionStart ?? 0;
    const e = chBodyIn.selectionEnd ?? 0;
    if (e > s) {
      const sel = chBodyIn.value.slice(s, e);
      chBodyIn.value = chBodyIn.value.slice(0, s) + toSmartTypography(sel) + chBodyIn.value.slice(e);
    } else {
      chBodyIn.value = toSmartTypography(chBodyIn.value);
    }
    if (previewMode) chPreview.innerHTML = editableTextToHtml(chBodyIn.value);
    onEditorInput();
    toast('Applied literary quotes & em-dashes');
  });

  // Import .txt / .md file into editor
  const importFile = document.getElementById('admImportFile');
  document.getElementById('admImportBtn')?.addEventListener('click', () => importFile?.click());
  importFile?.addEventListener('change', async () => {
    const file = importFile.files?.[0];
    importFile.value = '';
    if (!file) return;
    let text = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const firstHeading = text.match(/^#\s+(.+)\n+/);
    if (firstHeading) {
      if (!chTitleIn.value.trim()) chTitleIn.value = firstHeading[1].trim();
      text = text.slice(firstHeading[0].length);
    }
    chBodyIn.value = text.trim();
    if (previewMode) chPreview.innerHTML = editableTextToHtml(chBodyIn.value);
    onEditorInput();
    toast(`Imported ${file.name}`);
  });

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

  async function uploadImageToBucket(file, path) {
    if (file.size > 5 * 1024 * 1024) throw new Error('Illustration must be 5 MB or smaller');
    const up = await fetch(`${ctx.url}/storage/v1/object/illustrations/${path}`, {
      method: 'POST',
      headers: {
        apikey: ctx.key,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'x-upsert': 'true',
        'Content-Type': file.type || 'image/jpeg'
      },
      body: file
    });
    if (!up.ok) {
      const d = await up.json().catch(() => ({}));
      throw new Error(d?.message || 'Upload failed — ensure illustrations bucket exists.');
    }
    return `${ctx.url}/storage/v1/object/public/illustrations/${path}`;
  }

  // Inline Chapter Illustration upload
  const inlineImgBtn = document.getElementById('admInlineImgBtn');
  const inlineImgFile = document.getElementById('admInlineImgFile');
  inlineImgBtn?.addEventListener('click', () => inlineImgFile?.click());
  inlineImgFile?.addEventListener('change', async () => {
    const file = inlineImgFile.files?.[0];
    inlineImgFile.value = '';
    if (!file) return;
    inlineImgBtn.disabled = true;
    inlineImgBtn.textContent = 'Uploading…';
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${encodeURIComponent(bookSel.value)}/inline-${Date.now()}.${ext}`;
      const pubUrl = await uploadImageToBucket(file, path);
      const caption = (prompt('Optional caption for this inline illustration:', '') ?? '').trim();
      const s = chBodyIn.selectionStart ?? chBodyIn.value.length;
      const e = chBodyIn.selectionEnd ?? chBodyIn.value.length;
      const ins = `\n\n![${caption}](${pubUrl})\n\n`;
      chBodyIn.value = chBodyIn.value.slice(0, s) + ins + chBodyIn.value.slice(e);
      chBodyIn.focus();
      if (previewMode) chPreview.innerHTML = editableTextToHtml(chBodyIn.value);
      updateEditorStats();
      toast('Inline illustration inserted');
    } catch (err) {
      toast(err.message);
    } finally {
      inlineImgBtn.disabled = false;
      inlineImgBtn.textContent = '🖼+ Inline Art';
    }
  });

  // Chapter Illustration upload
  illusPick.addEventListener('click', () => illusFile.click());
  illusClear.addEventListener('click', () => setIllus(''));
  illusFile.addEventListener('change', async () => {
    const file = illusFile.files?.[0];
    illusFile.value = '';
    if (!file) return;
    illusPick.disabled = true;
    illusPick.textContent = 'Uploading…';
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${encodeURIComponent(bookSel.value)}/ch-${Number(chNumIn.value || 1)}-${Date.now()}.${ext}`;
      const pubUrl = await uploadImageToBucket(file, path);
      setIllus(pubUrl);
      toast('Illustration uploaded');
    } catch (err) {
      toast(err.message);
    } finally {
      illusPick.disabled = false;
      illusPick.textContent = '🖼 Upload Chapter Illustration';
    }
  });

  // Export clean Book JSON (for snapshotting live chapters into data/books/)
  document.getElementById('admExportJson')?.addEventListener('click', () => {
    const bookKey = bookSel.value;
    const payload = { key: bookKey, chapters: currentChapters };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${bookKey}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast(`Exported ${bookKey}.json (${currentChapters.length} chapters)`);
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
        throw new Error(d?.message || 'Could not save chapter — run the chapters SQL migration first.');
      }
      clearDraft(bookKey, chSel.value);
      clearDraft(bookKey, String(chNum));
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
      if (!res.ok) throw new Error('Could not delete chapter.');
      clearDraft(bookKey, chSel.value);
      clearDraft(bookKey, String(chNum));
      invalidateBookCache(bookKey);
      await loadBookForStudio(bookKey);
      toast(`Chapter ${chNum} deleted`);
    } catch (err) {
      toast(err.message);
    }
  });

  loadBookForStudio(bookSel.value);

  // ---------- Art Atelier Studio Logic ----------
  const plateBook = document.getElementById('admPlateBook');
  const plateCap = document.getElementById('admPlateCaption');
  const plateFile = document.getElementById('admPlateFile');
  const plateBtn = document.getElementById('admPlateUploadBtn');
  const plateList = document.getElementById('admPlateList');
  const plateCount = document.getElementById('admPlateCount');

  async function loadLivePlates() {
    try {
      const r = await fetch(`${ctx.url}/rest/v1/gallery_plates?select=id,book_key,src,caption,created_at&order=created_at.desc`, { headers });
      const rows = r.ok ? await r.json() : [];
      if (plateCount) plateCount.textContent = `${rows.length} live plate${rows.length === 1 ? '' : 's'}`;
      if (!plateList) return;
      if (!rows.length) {
        plateList.innerHTML = '<div class="muted">No live-uploaded Art Atelier plates yet.</div>';
        return;
      }
      plateList.innerHTML = rows.map(p => `
        <div class="adm-item" data-plate-id="${esc(p.id)}">
          <img class="adm-plate-thumb" src="${esc(p.src)}" alt="${esc(p.caption)}" loading="lazy">
          <div style="min-width:0;flex:1">
            <div style="font-size:.76rem;color:var(--accent-2)"><strong>${esc(p.book_key)}</strong></div>
            <div style="font-size:.84rem;color:var(--ink-2);word-break:break-word">${esc(p.caption)}</div>
          </div>
          <button type="button" class="btn-sm ghost" data-plate-del="${esc(p.id)}">Delete</button>
        </div>
      `).join('');
    } catch {
      if (plateCount) plateCount.textContent = 'Unavailable';
    }
  }

  plateBtn?.addEventListener('click', () => {
    if (!plateCap?.value.trim()) {
      toast('Enter a caption before uploading a plate.');
      plateCap?.focus();
      return;
    }
    plateFile?.click();
  });

  plateFile?.addEventListener('change', async () => {
    const file = plateFile.files?.[0];
    plateFile.value = '';
    if (!file) return;
    const caption = plateCap.value.trim();
    const bookKey = plateBook.value;
    plateBtn.disabled = true;
    plateBtn.textContent = 'Uploading…';
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `atelier/${encodeURIComponent(bookKey)}/${Date.now()}.${ext}`;
      const pubUrl = await uploadImageToBucket(file, path);
      const res = await fetch(`${ctx.url}/rest/v1/gallery_plates`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify({ book_key: bookKey, src: pubUrl, caption, alt: caption })
      });
      if (!res.ok) throw new Error('Could not save plate metadata.');
      plateCap.value = '';
      invalidateBookCache();
      await loadLivePlates();
      toast('Illustration added to Art Atelier!');
    } catch (err) {
      toast(err.message);
    } finally {
      plateBtn.disabled = false;
      plateBtn.textContent = '🖼 Upload to Atelier';
    }
  });

  plateList?.addEventListener('click', async e => {
    const btn = e.target.closest('[data-plate-del]');
    if (!btn || !confirm('Remove this illustration from Art Atelier?')) return;
    const id = btn.getAttribute('data-plate-del');
    const res = await fetch(`${ctx.url}/rest/v1/gallery_plates?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers });
    if (res.ok) {
      btn.closest('[data-plate-id]')?.remove();
      invalidateBookCache();
      toast('Plate removed');
    } else {
      toast('Could not remove plate');
    }
  });

  loadLivePlates();

  // ---------- Comic Studio Logic ----------
  const comicBook = document.getElementById('admComicBook');
  const comicSel = document.getElementById('admComicSel');
  const comicNum = document.getElementById('admComicNum');
  const comicTitle = document.getElementById('admComicTitle');
  const comicSum = document.getElementById('admComicSummary');
  const comicFiles = document.getElementById('admComicFiles');
  const comicPick = document.getElementById('admComicPick');
  const comicPagesEl = document.getElementById('admComicPages');
  const comicCount = document.getElementById('admComicCount');
  const delComicBtn = document.getElementById('admDelComic');
  const openComicsA = document.getElementById('admOpenComics');

  let allComicEps = [];
  let comicPages = [];

  function renderComicPagesList() {
    if (!comicPagesEl) return;
    if (!comicPages.length) {
      comicPagesEl.innerHTML = '';
      return;
    }
    comicPagesEl.innerHTML = comicPages.map((p, i) => `
      <div class="adm-comic-pg" data-cpg-idx="${i}">
        <img class="adm-plate-thumb" src="${esc(p.url)}" alt="Page ${i + 1}">
        <span style="font-size:.76rem;color:var(--dim);min-width:44px">Pg. ${i + 1}</span>
        <input type="text" data-cpg-cap="${i}" value="${esc(p.caption || '')}" placeholder="Optional panel caption…">
        <button type="button" class="btn-sm ghost" data-cpg-up="${i}" ${i === 0 ? 'disabled' : ''} title="Move up">↑</button>
        <button type="button" class="btn-sm ghost" data-cpg-dn="${i}" ${i === comicPages.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
        <button type="button" class="btn-sm ghost" data-cpg-rm="${i}" style="color:#f0a1b1" title="Remove page">✕</button>
      </div>
    `).join('');
  }

  function loadComicEpisodeIntoEditor(val) {
    const bk = comicBook.value;
    const eps = allComicEps.filter(e => e.book_key === bk);
    if (val === '__new__') {
      const nextNum = eps.length ? Math.max(...eps.map(e => Number(e.episode_num))) + 1 : 1;
      comicNum.value = String(nextNum);
      comicTitle.value = '';
      comicSum.value = '';
      comicPages = [];
      delComicBtn.hidden = true;
      openComicsA.href = `#/comics/${bk}`;
    } else {
      const ep = eps.find(e => Number(e.episode_num) === Number(val));
      if (ep) {
        comicNum.value = String(ep.episode_num);
        comicTitle.value = ep.title || '';
        comicSum.value = ep.summary || '';
        comicPages = Array.isArray(ep.pages) ? ep.pages.map(p => ({ ...p })) : [];
        delComicBtn.hidden = false;
        openComicsA.href = `#/comics/${bk}/${ep.episode_num}`;
      }
    }
    renderComicPagesList();
  }

  async function refreshComicStudio() {
    invalidateBookCache();
    allComicEps = await getComicEpisodes().catch(() => []);
    if (comicCount) comicCount.textContent = `${allComicEps.length} episode${allComicEps.length === 1 ? '' : 's'} total`;
    const eps = allComicEps.filter(e => e.book_key === comicBook.value);
    comicSel.innerHTML = `<option value="__new__">+ New Episode</option>` +
      eps.map(e => `<option value="${e.episode_num}">Ep. ${e.episode_num}: ${esc(e.title)}</option>`).join('');
    loadComicEpisodeIntoEditor('__new__');
  }

  comicBook?.addEventListener('change', () => {
    const eps = allComicEps.filter(e => e.book_key === comicBook.value);
    comicSel.innerHTML = `<option value="__new__">+ New Episode</option>` +
      eps.map(e => `<option value="${e.episode_num}">Ep. ${e.episode_num}: ${esc(e.title)}</option>`).join('');
    loadComicEpisodeIntoEditor('__new__');
  });
  comicSel?.addEventListener('change', () => loadComicEpisodeIntoEditor(comicSel.value));

  comicPick?.addEventListener('click', () => comicFiles?.click());
  comicFiles?.addEventListener('change', async () => {
    const files = [...(comicFiles.files || [])];
    comicFiles.value = '';
    if (!files.length) return;
    comicPick.disabled = true;
    comicPick.textContent = `Uploading 0/${files.length}…`;
    try {
      for (let i = 0; i < files.length; i++) {
        comicPick.textContent = `Uploading ${i + 1}/${files.length}…`;
        const file = files[i];
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `comics/${encodeURIComponent(comicBook.value)}/ep-${Number(comicNum.value || 1)}-${Date.now()}-${i}.${ext}`;
        const pubUrl = await uploadImageToBucket(file, path);
        comicPages.push({ url: pubUrl, caption: '' });
      }
      renderComicPagesList();
      toast(`Uploaded ${files.length} comic page${files.length === 1 ? '' : 's'}`);
    } catch (err) {
      toast(err.message);
    } finally {
      comicPick.disabled = false;
      comicPick.textContent = '◫ Add Comic Pages / Panels (Multi-select)';
    }
  });

  comicPagesEl?.addEventListener('input', e => {
    const inp = e.target.closest('[data-cpg-cap]');
    if (!inp) return;
    const i = Number(inp.getAttribute('data-cpg-cap'));
    if (comicPages[i]) comicPages[i].caption = inp.value;
  });

  comicPagesEl?.addEventListener('click', e => {
    const up = e.target.closest('[data-cpg-up]');
    const dn = e.target.closest('[data-cpg-dn]');
    const rm = e.target.closest('[data-cpg-rm]');
    if (up) {
      const i = Number(up.getAttribute('data-cpg-up'));
      if (i > 0) { [comicPages[i - 1], comicPages[i]] = [comicPages[i], comicPages[i - 1]]; renderComicPagesList(); }
    } else if (dn) {
      const i = Number(dn.getAttribute('data-cpg-dn'));
      if (i < comicPages.length - 1) { [comicPages[i], comicPages[i + 1]] = [comicPages[i + 1], comicPages[i]]; renderComicPagesList(); }
    } else if (rm) {
      const i = Number(rm.getAttribute('data-cpg-rm'));
      comicPages.splice(i, 1);
      renderComicPagesList();
    }
  });

  document.getElementById('admSaveComic')?.addEventListener('click', async e => {
    const btn = e.currentTarget;
    const bk = comicBook.value;
    const epNum = Number(comicNum.value);
    const title = comicTitle.value.trim();
    if (!title || Number.isNaN(epNum) || epNum < 0) {
      toast('Enter a valid episode number and title.');
      return;
    }
    if (!comicPages.length) {
      toast('Upload at least 1 comic page/panel.');
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Publishing…';
    try {
      const res = await fetch(`${ctx.url}/rest/v1/comic_episodes?on_conflict=book_key,episode_num`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          book_key: bk,
          episode_num: epNum,
          title,
          summary: comicSum.value.trim(),
          pages: comicPages,
          updated_at: new Date().toISOString()
        })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d?.message || 'Could not publish comic episode.');
      }
      await refreshComicStudio();
      comicSel.value = String(epNum);
      loadComicEpisodeIntoEditor(String(epNum));
      toast(`Comic Episode ${epNum} published!`);
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Publish Comic Episode';
    }
  });

  delComicBtn?.addEventListener('click', async () => {
    const bk = comicBook.value;
    const epNum = Number(comicNum.value);
    if (!confirm(`Delete Comic Episode ${epNum} from ${bk}?`)) return;
    const res = await fetch(`${ctx.url}/rest/v1/comic_episodes?book_key=eq.${encodeURIComponent(bk)}&episode_num=eq.${epNum}`, {
      method: 'DELETE',
      headers
    });
    if (res.ok) {
      await refreshComicStudio();
      toast(`Comic Episode ${epNum} deleted`);
    } else {
      toast('Could not delete comic episode');
    }
  });

  refreshComicStudio();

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
    const csvCell = v => {
      const s = String(v ?? '');
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = ['email,source,created_at', ...subRows.map(s => [csvCell(s.email), csvCell(s.source || ''), csvCell(s.created_at || '')].join(','))].join('\n');
    navigator.clipboard?.writeText(csv).then(() => toast('Subscriber CSV copied'));
  });

  // ---------- Gazette JSON Builder ----------
  document.getElementById('admGazForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const book = document.getElementById('admGazBook').value;
    const quoteText = document.getElementById('admGazQuote')?.value.trim() || '';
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
      lead: document.getElementById('admGazBody').value.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean),
      pullQuote: quoteText,
      loreRefs: [],
      briefs: []
    };
    navigator.clipboard?.writeText(JSON.stringify(obj, null, 2)).then(() => toast('Gazette Issue JSON copied'));
  });
}
