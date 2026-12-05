// Full-Page Reader Profile (#/profile) — PFP, Display Name, Bio, Stats, Cloud Sync & Password.

import { esc, toast } from '../components.js';
import { READER_ROLES, getReaderLevel, getPersonaPref, setPersonaPref } from '../state.js';
import { setWorldTheme, setBreadcrumbs, highlightRail } from '../router.js';
import { getProfileHelpers, openAuthModal } from '../community.js';

export async function renderProfile() {
  setWorldTheme('site');
  highlightRail('profile');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'Reader Profile' }
  ]);
  document.title = 'Reader Profile — Land of Myths';

  const api = getProfileHelpers();
  const main = document.getElementById('appMain');
  const s = await api.ensureFreshSession();
  const user = s?.user || null;

  if (!user) {
    main.innerHTML = `
      <div class="wrap" style="padding:48px 24px;max-width:620px">
        <div class="panel" style="padding:30px">
          <div class="eyebrow" style="margin-bottom:6px">Reader Sanctuary</div>
          <h1 class="display" style="font-size:1.85rem;margin:0 0 10px">Sign in to view your Profile</h1>
          <p style="color:var(--dim);margin:0 0 20px">
            Access your profile picture, bio, reading stats, cloud bookmark sync, and password settings.
          </p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn primary" id="profPageSignIn">Sign in / Create account</button>
            <button type="button" class="btn ghost" id="profPageReset">Reset password</button>
            <a class="btn ghost" href="#/">Return Home</a>
          </div>
        </div>
      </div>
    `;
    document.getElementById('profPageSignIn')?.addEventListener('click', () => openAuthModal('signin'));
    document.getElementById('profPageReset')?.addEventListener('click', () => openAuthModal('reset'));
    return;
  }

  const prof = (await api.loadMyProfile(user.id)) || api.myProfileCache[user.id] || {};
  const name = prof.display_name || api.displayName(user);
  const bio = prof.bio ?? user.user_metadata?.bio ?? '';
  const avatarUrl = prof.avatar_url || user.user_metadata?.avatar_url || '';
  const socials = user.user_metadata?.socials || {};
  const role = prof.role || 'reader';
  const ini = name.charAt(0).toUpperCase();
  const isRecovery = sessionStorage.getItem('lom-pw-recovery') === '1';

  const socialHtml = [
    { key: 'instagram', label: 'Instagram', icon: '📸' },
    { key: 'github', label: 'GitHub', icon: '⌘' },
    { key: 'facebook', label: 'Facebook', icon: '📘' },
    { key: 'spotify', label: 'Spotify', icon: '🎵' }
  ].filter(sItem => socials[sItem.key]).map(sItem =>
    `<a class="pill-btn" href="${esc(socials[sItem.key])}" target="_blank" rel="noopener noreferrer">${sItem.icon} ${esc(sItem.label)}</a>`
  ).join('');

  let chCount = 0, bmCount = 0, noteCount = 0;
  const lvl = getReaderLevel();
  chCount = lvl.chCount; bmCount = lvl.bmCount; noteCount = lvl.noteCount;
  const activePersona = getPersonaPref();

  main.innerHTML = `
    <div class="wrap profile-wrap">
      <section class="panel profile-hero">
        <div class="profile-avatar-lg" id="pgAvatarWrap">
          <span id="pgAvatarInit" ${avatarUrl ? 'hidden' : ''}>${esc(ini)}</span>
          <img id="pgAvatarImg" src="${avatarUrl ? esc(avatarUrl) : ''}" alt="${esc(name)}" ${avatarUrl ? '' : 'hidden'}>
        </div>
        <div class="profile-hero-info">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <h1 class="display" id="pgNameTitle" style="font-size:clamp(1.6rem,3vw,2.3rem);margin:0">${esc(name)}</h1>
            ${role && role !== 'reader' ? `<span class="badge canon">${esc(role)}</span>` : '<span class="badge">reader</span>'}
          </div>
          <div class="muted" style="font-size:.86rem;margin-top:4px">${esc(user.email || '')}</div>
          <p id="pgBioPreview" style="margin:10px 0 0;color:var(--ink-2);font-size:.94rem;line-height:1.55" ${bio ? '' : 'hidden'}>${esc(bio)}</p>
          <div id="pgSocialBadges" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px" ${socialHtml ? '' : 'hidden'}>${socialHtml}</div>
          <div class="prof-pfp-row" style="margin-top:14px">
            <input type="file" id="pgAvatarFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
            <button type="button" class="btn-sm primary" id="pgAvatarPick">Upload Profile Picture</button>
            <button type="button" class="btn-sm ghost" id="pgAvatarRemove" ${avatarUrl ? '' : 'hidden'}>Remove Photo</button>
            <span class="muted" style="font-size:.76rem">JPG, PNG or WebP (max 2 MB)</span>
          </div>
        </div>
        <div class="profile-hero-actions">
          ${(role === 'author' || role === 'moderator') ? '<a class="btn-sm primary" href="#/admin">⚙ Author Desk</a>' : ''}
          <button type="button" class="btn-sm ghost" id="pgSignOut">Sign out</button>
        </div>
      </section>

      <div id="pgNotice" class="auth-notice" hidden style="margin-top:14px"></div>

      <div class="profile-grid">
        <section class="panel" style="padding:22px">
          <div class="sec-head" style="margin-bottom:14px">
            <h2 style="font-size:1.25rem">Edit Profile</h2>
            <span class="count">Public reader identity</span>
          </div>
          <form class="auth-form" id="pgProfForm">
            <label class="auth-field">
              <span>Display name</span>
              <input type="text" id="pgNewName" maxlength="60" required value="${esc(name)}">
            </label>
            <label class="auth-field">
              <span>Bio</span>
              <textarea class="prof-bio-input" id="pgBio" maxlength="300" rows="4" placeholder="Tell other readers about yourself…">${esc(bio)}</textarea>
              <span class="prof-bio-count" id="pgBioCount">${bio.length} / 300</span>
            </label>
            <button type="submit" class="btn primary" id="pgSaveBtn">Save Profile</button>
          </form>
        </section>

        <section class="panel" style="padding:22px">
          <div class="sec-head" style="margin-bottom:14px">
            <h2 style="font-size:1.25rem">Connected Socials</h2>
            <span class="count">Instagram · GitHub · Facebook · Spotify</span>
          </div>
          <form class="auth-form" id="pgSocialForm">
            <label class="auth-field">
              <span>📸 Instagram (@handle or URL)</span>
              <input type="text" id="pgSocIg" value="${esc(socials.instagram || '')}" placeholder="https://instagram.com/yourhandle or @yourhandle">
            </label>
            <label class="auth-field">
              <span>⌘ GitHub (@username or URL)</span>
              <input type="text" id="pgSocGh" value="${esc(socials.github || '')}" placeholder="https://github.com/username or @username">
            </label>
            <label class="auth-field">
              <span>📘 Facebook (profile URL or handle)</span>
              <input type="text" id="pgSocFb" value="${esc(socials.facebook || '')}" placeholder="https://facebook.com/yourprofile">
            </label>
            <label class="auth-field">
              <span>🎵 Spotify (profile URL)</span>
              <input type="text" id="pgSocSp" value="${esc(socials.spotify || '')}" placeholder="https://open.spotify.com/user/...">
            </label>
            <button type="submit" class="btn primary" id="pgSocialBtn">Save Connected Socials</button>
          </form>
        </section>

        <div style="display:flex;flex-direction:column;gap:18px">
          <section class="panel" style="padding:22px">
            <div class="sec-head" style="margin-bottom:14px">
              <h2 style="font-size:1.25rem">Level ${lvl.level} · ${esc(lvl.title)}</h2>
              <button type="button" class="btn-sm ghost" id="pgSyncBtn">☁ Sync Progress</button>
            </div>
            <div class="lvl-bar-wrap">
              <div class="lvl-bar-top">
                <span>${lvl.xp} Total XP</span>
                <span>${lvl.intoLevel} / ${lvl.nextXp} XP to Lv. ${lvl.level + 1}</span>
              </div>
              <div class="desk-track"><i style="width:${lvl.pct}%"></i></div>
            </div>
            <div class="prof-stats" style="margin:12px 0 0;grid-template-columns:repeat(3,1fr)">
              <div><strong id="pgStatCh">${chCount}</strong><span>Chapters Read</span></div>
              <div><strong id="pgStatBm">${bmCount}</strong><span>Bookmarks</span></div>
              <div><strong id="pgStatNt">${noteCount}</strong><span>Margin Notes</span></div>
            </div>
          </section>

          <section class="panel" style="padding:22px">
            <div class="sec-head" style="margin-bottom:12px">
              <h2 style="font-size:1.25rem">Reader Role &amp; Window Font</h2>
              <span class="count">Each role changes font &amp; perk</span>
            </div>
            <div class="role-grid" id="pgRoleGrid">
              ${READER_ROLES.map(r => `
                <button type="button" class="role-card${r.key === activePersona ? ' on' : ''}" data-pick-role="${r.key}">
                  <div class="role-card-top">
                    <span>${r.icon} <strong>${esc(r.name)}</strong></span>
                    <small>${esc(r.fontLabel)}</small>
                  </div>
                  <div class="role-perk">Perk: ${esc(r.perk)}</div>
                  <p>${esc(r.desc)}</p>
                </button>
              `).join('')}
            </div>
          </section>

          <section class="panel" style="padding:22px;${isRecovery ? 'border-color:var(--accent)' : ''}">
            <div class="sec-head" style="margin-bottom:14px">
              <h2 style="font-size:1.25rem">${isRecovery ? 'Set New Password (Recovery)' : 'Change Password'}</h2>
              <span class="count">Direct update</span>
            </div>
            <form class="auth-form" id="pgPwForm">
              <label class="auth-field">
                <span>New password</span>
                <input type="password" id="pgNewPass" minlength="6" required placeholder="At least 6 characters" autocomplete="new-password">
              </label>
              <label class="auth-field">
                <span>Confirm new password</span>
                <input type="password" id="pgConfirmPass" minlength="6" required placeholder="Re-enter password" autocomplete="new-password">
              </label>
              <button type="submit" class="btn ghost" id="pgPwBtn">Update Password</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  `;

  const noticeEl = document.getElementById('pgNotice');
  function showNotice(msg, kind = 'ok') {
    if (!noticeEl) return;
    if (!msg) { noticeEl.hidden = true; return; }
    noticeEl.hidden = false;
    noticeEl.textContent = msg;
    noticeEl.className = `auth-notice ${kind}`;
  }
  if (isRecovery) {
    showNotice('Password recovery verified. Enter your new password in the Change Password card below.', 'ok');
    sessionStorage.removeItem('lom-pw-recovery');
  }

  const bioIn = document.getElementById('pgBio');
  const bioCnt = document.getElementById('pgBioCount');
  bioIn?.addEventListener('input', () => {
    if (bioCnt) bioCnt.textContent = `${bioIn.value.length} / 300`;
  });

  // Reader Role Picker (changes window font + unique feature)
  document.getElementById('pgRoleGrid')?.addEventListener('click', e => {
    const card = e.target.closest('[data-pick-role]');
    if (!card) return;
    const roleKey = card.getAttribute('data-pick-role');
    setPersonaPref(roleKey);
    document.querySelectorAll('#pgRoleGrid [data-pick-role]').forEach(c => {
      c.classList.toggle('on', c.getAttribute('data-pick-role') === roleKey);
    });
    const picked = READER_ROLES.find(r => r.key === roleKey);
    if (picked) {
      showNotice(`Role switched to ${picked.name} (${picked.fontLabel}) — Perk active: ${picked.perk}`, 'ok');
      toast(`${picked.icon} ${picked.name} activated`);
    }
  });

  // Upload PFP
  const fileIn = document.getElementById('pgAvatarFile');
  const pickBtn = document.getElementById('pgAvatarPick');
  const remBtn = document.getElementById('pgAvatarRemove');
  pickBtn?.addEventListener('click', () => fileIn?.click());

  fileIn?.addEventListener('change', async () => {
    const file = fileIn.files?.[0];
    fileIn.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showNotice('Image must be 2 MB or smaller.', 'err'); return; }
    pickBtn.disabled = true;
    pickBtn.textContent = 'Uploading…';
    try {
      const ses = await api.ensureFreshSession();
      if (!ses) throw new Error('Please sign in again.');
      const blob = await api.resizeAvatarToJpegBlob(file, 256);
      const { url, key } = api.getCfg();
      const objPath = `${encodeURIComponent(ses.user.id)}/avatar.jpg`;
      const up = await fetch(`${url}/storage/v1/object/avatars/${objPath}`, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${ses.access_token}`, 'x-upsert': 'true', 'Content-Type': 'image/jpeg' },
        body: blob
      });
      if (!up.ok) throw new Error('Could not upload profile picture.');
      const publicUrl = `${url}/storage/v1/object/public/avatars/${objPath}?v=${Date.now()}`;
      const r = await api.sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ses.access_token}` },
        body: JSON.stringify({ data: { avatar_url: publicUrl } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Could not save profile picture.');
      ses.user = d;
      api.saveSession(ses);
      await api.upsertProfileRow(ses.access_token, { id: ses.user.id, display_name: api.displayName(ses.user), avatar_url: publicUrl });
      document.getElementById('pgAvatarImg').src = publicUrl;
      document.getElementById('pgAvatarImg').hidden = false;
      document.getElementById('pgAvatarInit').hidden = true;
      remBtn.hidden = false;
      api.syncAuthUI();
      showNotice('Profile picture updated.', 'ok');
    } catch (err) {
      showNotice(err.message, 'err');
    } finally {
      pickBtn.disabled = false;
      pickBtn.textContent = 'Upload Profile Picture';
    }
  });

  remBtn?.addEventListener('click', async () => {
    try {
      const ses = await api.ensureFreshSession();
      if (!ses) throw new Error('Please sign in again.');
      const { url, key } = api.getCfg();
      fetch(`${url}/storage/v1/object/avatars/${encodeURIComponent(ses.user.id)}/avatar.jpg`, {
        method: 'DELETE',
        headers: { apikey: key, Authorization: `Bearer ${ses.access_token}` }
      }).catch(() => {});
      const r = await api.sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ses.access_token}` },
        body: JSON.stringify({ data: { avatar_url: '' } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Could not remove photo.');
      ses.user = d;
      api.saveSession(ses);
      await api.upsertProfileRow(ses.access_token, { id: ses.user.id, display_name: api.displayName(ses.user), avatar_url: '' });
      document.getElementById('pgAvatarImg').hidden = true;
      document.getElementById('pgAvatarInit').hidden = false;
      remBtn.hidden = true;
      api.syncAuthUI();
      showNotice('Profile picture removed.', 'ok');
    } catch (err) {
      showNotice(err.message, 'err');
    }
  });

  // Save Display Name & Bio
  document.getElementById('pgProfForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const rawName = document.getElementById('pgNewName').value.trim();
    const rawBio = (document.getElementById('pgBio')?.value || '').trim().slice(0, 300);
    const newName = api.censorObsceneText(rawName).text;
    const newBio = api.censorObsceneText(rawBio).text;
    if (!newName) return;
    const btn = document.getElementById('pgSaveBtn');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const ses = await api.ensureFreshSession();
      if (!ses) throw new Error('Please sign in again.');
      const r = await api.sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ses.access_token}` },
        body: JSON.stringify({ data: { display_name: newName, bio: newBio } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Could not save profile.');
      ses.user = d;
      api.saveSession(ses);
      await api.upsertProfileRow(ses.access_token, { id: ses.user.id, display_name: newName, bio: newBio });
      document.getElementById('pgNameTitle').textContent = newName;
      const bp = document.getElementById('pgBioPreview');
      bp.textContent = newBio;
      bp.hidden = !newBio;
      api.syncAuthUI();
      showNotice('Profile saved.', 'ok');
    } catch (err) {
      showNotice(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Profile';
    }
  });

  // Save Connected Socials
  function normSocialUrl(raw, prefix) {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (/^https?:\/\//i.test(v)) return v;
    return prefix + v.replace(/^@+/, '');
  }
  document.getElementById('pgSocialForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const nextSocials = {
      instagram: normSocialUrl(document.getElementById('pgSocIg')?.value, 'https://instagram.com/'),
      github: normSocialUrl(document.getElementById('pgSocGh')?.value, 'https://github.com/'),
      facebook: normSocialUrl(document.getElementById('pgSocFb')?.value, 'https://facebook.com/'),
      spotify: normSocialUrl(document.getElementById('pgSocSp')?.value, 'https://open.spotify.com/user/')
    };
    const btn = document.getElementById('pgSocialBtn');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const ses = await api.ensureFreshSession();
      if (!ses) throw new Error('Please sign in again.');
      const r = await api.sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ses.access_token}` },
        body: JSON.stringify({ data: { socials: nextSocials } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Could not save socials.');
      ses.user = d;
      api.saveSession(ses);
      const badges = [
        { key: 'instagram', label: 'Instagram', icon: '📸' },
        { key: 'github', label: 'GitHub', icon: '⌘' },
        { key: 'facebook', label: 'Facebook', icon: '📘' },
        { key: 'spotify', label: 'Spotify', icon: '🎵' }
      ].filter(x => nextSocials[x.key]).map(x =>
        `<a class="pill-btn" href="${esc(nextSocials[x.key])}" target="_blank" rel="noopener noreferrer">${x.icon} ${esc(x.label)}</a>`
      ).join('');
      const wrap = document.getElementById('pgSocialBadges');
      if (wrap) { wrap.innerHTML = badges; wrap.hidden = !badges; }
      showNotice('Connected socials saved.', 'ok');
      toast('Social links updated');
    } catch (err) {
      showNotice(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Connected Socials';
    }
  });

  // Cloud Sync
  document.getElementById('pgSyncBtn')?.addEventListener('click', async e => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Syncing…';
    try {
      const ses = await api.ensureFreshSession();
      if (!ses) throw new Error('Please sign in again.');
      const snapshot = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.startsWith('lom-pos-') || k.startsWith('lom-bm-') || k.startsWith('lom-rx-')) snapshot[k] = localStorage.getItem(k);
      }
      const cloud = ses.user?.user_metadata?.reader_sync || {};
      for (const [k, v] of Object.entries(cloud)) {
        if (!snapshot[k] && typeof v === 'string') { localStorage.setItem(k, v); snapshot[k] = v; }
      }
      const r = await api.sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ses.access_token}` },
        body: JSON.stringify({ data: { reader_sync: snapshot } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Sync failed.');
      ses.user = d;
      api.saveSession(ses);
      showNotice('Bookmarks & reading progress synced to cloud.', 'ok');
    } catch (err) {
      showNotice(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = '☁ Sync Progress';
    }
  });

  // Change / Reset Password directly
  document.getElementById('pgPwForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const p1 = document.getElementById('pgNewPass').value;
    const p2 = document.getElementById('pgConfirmPass').value;
    if (p1.length < 6) { showNotice('Password must be at least 6 characters.', 'err'); return; }
    if (p1 !== p2) { showNotice('Passwords do not match.', 'err'); return; }
    const btn = document.getElementById('pgPwBtn');
    btn.disabled = true;
    btn.textContent = 'Updating…';
    try {
      const ses = await api.ensureFreshSession();
      if (!ses) throw new Error('Please sign in again.');
      const r = await api.sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ses.access_token}` },
        body: JSON.stringify({ password: p1 })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || d.error_description || 'Could not update password.');
      document.getElementById('pgNewPass').value = '';
      document.getElementById('pgConfirmPass').value = '';
      showNotice('Password updated successfully!', 'ok');
      toast('Password updated');
    } catch (err) {
      showNotice(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Update Password';
    }
  });

  // Sign Out
  document.getElementById('pgSignOut')?.addEventListener('click', () => {
    const ses = api.loadSession();
    if (ses?.user?.id) delete api.myProfileCache[ses.user.id];
    if (api.getCfg().enabled && ses?.access_token) {
      api.sbFetch('/auth/v1/logout', { method: 'POST', headers: { Authorization: `Bearer ${ses.access_token}` } }).catch(() => {});
    }
    api.saveSession(null);
    api.syncAuthUI();
    toast('Signed out');
    location.hash = '#/';
  });
}
