// Reader accounts & threaded chapter/lore discussion powered by Supabase (REST + GoTrue).
// Degrades cleanly when Supabase URL / anonKey are unset in config.js.

import { esc, toast } from './components.js';

const SESS_KEY = 'th-sb-session';

function getCfg() {
  const cfg = window.SITE_AUTH || {};
  const cap = window.SITE_CAPTCHA || {};
  const url = String(cfg.url || '').replace(/\/+$/, '');
  const key = String(cfg.anonKey || '');
  return {
    url,
    key,
    enabled: !!(url && key),
    captchaProvider: cap.provider === 'hcaptcha' ? 'hcaptcha' : 'turnstile',
    captchaSiteKey: String(cap.siteKey || '').trim()
  };
}

let captchaLoader = null;
function loadCaptchaScript(provider) {
  if (captchaLoader) return captchaLoader;
  captchaLoader = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.async = true;
    s.defer = true;
    s.src = provider === 'hcaptcha'
      ? 'https://js.hcaptcha.com/1/api.js?render=explicit'
      : 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load CAPTCHA script'));
    document.head.appendChild(s);
  });
  return captchaLoader;
}

// Shared anti-bot connection verification gate (server HMAC challenge + timing + honeypot + optional Turnstile/hCaptcha)
function createBotGate(container) {
  const state = {
    mountedAt: Date.now(),
    challenge: null,
    humanClicked: false,
    captchaToken: '',
    widgetId: null
  };

  if (!container) {
    return {
      reset() {},
      isReady: () => true,
      payload: () => ({})
    };
  }

  container.innerHTML = `
    <div class="bot-gate">
      <input type="text" class="hp-trap" name="website_url" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button type="button" class="bot-gate-btn" data-bot-verify data-verified="false">
        <span class="bot-box" aria-hidden="true"></span>
        <span class="bot-label">Verify connection (anti-bot check)</span>
        <span class="bot-shield">Protected</span>
      </button>
      <div class="bot-widget" data-bot-widget hidden></div>
    </div>
  `;

  const hpIn = container.querySelector('.hp-trap');
  const btn = container.querySelector('[data-bot-verify]');
  const box = container.querySelector('.bot-box');
  const lbl = container.querySelector('.bot-label');
  const widgetEl = container.querySelector('[data-bot-widget]');

  async function fetchChallenge() {
    const { url, key, enabled } = getCfg();
    if (!enabled) return;
    try {
      const r = await fetch(`${url}/functions/v1/verify-connection`, {
        method: 'GET',
        headers: { apikey: key }
      });
      if (r.ok) state.challenge = await r.json();
    } catch {}
  }

  async function initExternalCaptcha() {
    const { captchaProvider, captchaSiteKey } = getCfg();
    if (!captchaSiteKey) return;
    widgetEl.hidden = false;
    btn.hidden = true;
    try {
      await loadCaptchaScript(captchaProvider);
      if (captchaProvider === 'hcaptcha' && window.hcaptcha) {
        state.widgetId = window.hcaptcha.render(widgetEl, {
          sitekey: captchaSiteKey,
          theme: 'dark',
          callback: tok => { state.captchaToken = tok; state.humanClicked = true; }
        });
      } else if (window.turnstile) {
        state.widgetId = window.turnstile.render(widgetEl, {
          sitekey: captchaSiteKey,
          theme: 'dark',
          callback: tok => { state.captchaToken = tok; state.humanClicked = true; }
        });
      }
    } catch {
      widgetEl.hidden = true;
      btn.hidden = false;
    }
  }

  btn?.addEventListener('click', async e => {
    if (!e.isTrusted) return;
    if (!state.challenge) {
      lbl.textContent = 'Checking connection…';
      await fetchChallenge();
    }
    state.humanClicked = true;
    btn.setAttribute('data-verified', 'true');
    box.textContent = '✓';
    lbl.textContent = 'Connection verified';
  });

  fetchChallenge();
  initExternalCaptcha();

  return {
    reset() {
      state.mountedAt = Date.now();
      state.humanClicked = false;
      state.captchaToken = '';
      state.challenge = null;
      if (btn) {
        btn.setAttribute('data-verified', 'false');
        box.textContent = '';
        lbl.textContent = 'Verify connection (anti-bot check)';
      }
      const { captchaProvider, captchaSiteKey } = getCfg();
      if (captchaSiteKey && state.widgetId !== null) {
        try {
          if (captchaProvider === 'hcaptcha' && window.hcaptcha) window.hcaptcha.reset(state.widgetId);
          else if (window.turnstile) window.turnstile.reset(state.widgetId);
        } catch {}
      }
      fetchChallenge();
    },
    isReady() {
      const { captchaSiteKey } = getCfg();
      if (captchaSiteKey) return !!state.captchaToken;
      return !!(state.humanClicked && state.challenge);
    },
    getCaptchaToken() {
      return state.captchaToken;
    },
    payload(action) {
      const c = state.challenge || {};
      return {
        action,
        honeypot: hpIn ? hpIn.value : '',
        elapsed_ms: Date.now() - state.mountedAt,
        challenge_id: c.challenge_id || '',
        exp: c.exp || 0,
        a: c.a || 0,
        b: c.b || 0,
        answer: (c.a || 0) + (c.b || 0),
        sig: c.sig || '',
        turnstile_token: state.captchaToken || ''
      };
    }
  };
}

function loadSession() {
  try { return JSON.parse(localStorage.getItem(SESS_KEY) || 'null'); } catch { return null; }
}

function saveSession(s) {
  try {
    if (s) localStorage.setItem(SESS_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESS_KEY);
  } catch {}
}

function displayName(user) {
  if (!user) return 'Reader';
  const m = user.user_metadata || {};
  return m.display_name || m.full_name || m.user_name || (user.email ? user.email.split('@')[0] : 'Reader');
}

function sbFetch(path, opts = {}) {
  const { url, key } = getCfg();
  const headers = Object.assign({ apikey: key }, opts.headers || {});
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  return fetch(`${url}${path}`, Object.assign({}, opts, { headers }));
}

async function ensureFreshSession() {
  const { enabled } = getCfg();
  const s = loadSession();
  if (!s || !s.access_token) return null;
  const now = Math.floor(Date.now() / 1000);
  if (s.expires_at && s.expires_at - 60 > now) return s;
  if (!s.refresh_token || !enabled) { saveSession(null); return null; }
  try {
    const r = await sbFetch('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    if (!r.ok) throw new Error('expired');
    const data = await r.json();
    const next = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || s.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user || s.user
    };
    saveSession(next);
    return next;
  } catch {
    saveSession(null);
    syncAuthUI();
    return null;
  }
}

const OBSCENE_WORDS = [
  'fuck', 'fucking', 'fucked', 'fucker', 'motherfucker',
  'shit', 'shitty', 'bullshit', 'bitch', 'bitches',
  'asshole', 'dumbass', 'jackass', 'bastard',
  'dick', 'cock', 'pussy', 'cunt', 'whore', 'slut',
  'fag', 'faggot', 'nigger', 'nigga', 'retard', 'retarded'
];

function normalizeLeet(token) {
  return token
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/4/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
}

export function censorObsceneText(input) {
  if (!input) return { text: '', censored: false };
  let censored = false;
  const text = String(input).replace(/[A-Za-z0-9@!$*_|]+/g, tok => {
    const clean = normalizeLeet(tok);
    const squeezed = clean.replace(/(.)\1+/g, '$1');
    if (OBSCENE_WORDS.includes(clean) || OBSCENE_WORDS.includes(squeezed)) {
      censored = true;
      return tok.charAt(0) + '*'.repeat(Math.max(2, tok.length - 1));
    }
    return tok;
  });
  return { text, censored };
}

let authMode = 'signin';
let oauthProvidersPromise = null;
const myProfileCache = {};
const myProfilePending = {};

async function loadMyProfile(userId, force = false) {
  const { enabled } = getCfg();
  if (!enabled || !userId) return null;
  if (!force && myProfileCache[userId]) return myProfileCache[userId];
  if (!force && myProfilePending[userId]) return myProfilePending[userId];
  myProfilePending[userId] = sbFetch(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,display_name,bio,avatar_url,role`
  )
    .then(r => (r.ok ? r.json() : []))
    .then(rows => {
      const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
      if (row) myProfileCache[userId] = row;
      return row;
    })
    .catch(() => null)
    .finally(() => { delete myProfilePending[userId]; });
  return myProfilePending[userId];
}

async function upsertProfileRow(accessToken, row) {
  const r = await sbFetch('/rest/v1/profiles', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Prefer: 'resolution=merge-duplicates,return=representation'
    },
    body: JSON.stringify(row)
  });
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    throw new Error(d?.message || 'Could not save profile.');
  }
  const rows = await r.json().catch(() => []);
  const saved = Array.isArray(rows) && rows[0] ? rows[0] : row;
  if (saved?.id) myProfileCache[saved.id] = { ...(myProfileCache[saved.id] || {}), ...saved };
  return saved;
}

function resizeAvatarToJpegBlob(file, size = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
        const sy = Math.max(0, Math.floor((img.height - minSide) / 2));
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        canvas.toBlob(
          blob => (blob ? resolve(blob) : reject(new Error('Could not encode image.'))),
          'image/jpeg',
          0.86
        );
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function detectOAuthProviders() {
  const { enabled } = getCfg();
  if (!enabled) return Promise.resolve({ github: false, google: false, facebook: false, spotify: false });
  if (!oauthProvidersPromise) {
    oauthProvidersPromise = sbFetch('/auth/v1/settings')
      .then(r => (r.ok ? r.json() : {}))
      .then(d => ({
        github: !!(d?.external?.github),
        google: !!(d?.external?.google),
        facebook: !!(d?.external?.facebook),
        spotify: !!(d?.external?.spotify)
      }))
      .catch(() => ({ github: false, google: false, facebook: false, spotify: false }));
  }
  return oauthProvidersPromise;
}

function setNotice(msg, kind = '') {
  const notice = document.getElementById('authNotice');
  if (!notice) return;
  if (!msg) { notice.hidden = true; notice.textContent = ''; notice.className = 'auth-notice'; return; }
  notice.hidden = false;
  notice.textContent = msg;
  notice.className = `auth-notice${kind ? ' ' + kind : ''}`;
}

function setAuthMode(m) {
  authMode = m;
  setNotice('');
  document.querySelectorAll('#authTabs button').forEach(b => {
    const on = b.getAttribute('data-auth-tab') === m;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const nameWrap = document.getElementById('authNameWrap');
  const passWrap = document.getElementById('authPassWrap');
  const nameIn = document.getElementById('authName');
  const passIn = document.getElementById('authPass');
  const submitBtn = document.getElementById('authSubmit');
  if (nameWrap) nameWrap.hidden = m !== 'signup';
  if (nameIn) nameIn.required = m === 'signup';
  if (passWrap) passWrap.hidden = m === 'reset';
  if (passIn) {
    passIn.required = m !== 'reset';
    passIn.setAttribute('autocomplete', m === 'signup' ? 'new-password' : 'current-password');
  }
  if (submitBtn) {
    submitBtn.textContent = m === 'signup' ? 'Create account' : (m === 'reset' ? 'Send reset email' : 'Sign in');
  }
}

export function syncAuthUI() {
  const { enabled } = getCfg();
  const s = loadSession();
  const user = s?.user || null;
  const cached = user ? myProfileCache[user.id] : null;
  const name = user ? (cached?.display_name || displayName(user)) : 'Sign in';
  const avatarUrl = user ? (cached?.avatar_url || user.user_metadata?.avatar_url || '') : '';
  const bio = user ? (cached?.bio ?? user.user_metadata?.bio ?? '') : '';
  const role = user ? (cached?.role || '') : '';
  const ini = user ? name.charAt(0).toUpperCase() : '◉';

  document.querySelectorAll('[data-auth-open]').forEach(btn => {
    btn.classList.toggle('signed', !!user);
    const av = btn.querySelector('.acct-av');
    const lbl = btn.querySelector('.acct-lbl');
    if (av) {
      if (user && avatarUrl) {
        av.innerHTML = `<img src="${esc(avatarUrl)}" alt="">`;
      } else {
        av.textContent = user ? ini : '◉';
      }
    }
    if (lbl) lbl.textContent = user ? name : (btn.classList.contains('rail-acct-btn') ? 'Reader Account' : 'Sign in');
  });

  if (user && enabled && !cached && !myProfilePending[user.id]) {
    loadMyProfile(user.id).then(row => {
      if (row) syncAuthUI();
    });
  }

  const adminNav = document.getElementById('railAdminLink');
  if (adminNav) {
    const isAdmin = !!(user && (cached?.role === 'author' || cached?.role === 'moderator'));
    adminNav.hidden = !isAdmin;
  }

  const modal = document.getElementById('authModal');
  if (modal && !modal.hidden) {
    const titleEl = document.getElementById('authTitle');
    const subEl = document.getElementById('authSub');
    const tabs = document.getElementById('authTabs');
    const form = document.getElementById('authForm');
    const oauth = document.getElementById('authOauth');
    const prof = document.getElementById('authProfile');
    if (user) {
      titleEl.textContent = 'Reader Profile';
      subEl.textContent = 'Manage your display name, bio, and profile picture.';
      tabs.hidden = true; form.hidden = true; oauth.hidden = true; prof.hidden = false;

      const initEl = document.getElementById('profAvatarInit');
      const imgEl = document.getElementById('profAvatarImg');
      const remBtn = document.getElementById('profAvatarRemove');
      if (initEl) {
        initEl.textContent = ini;
        initEl.hidden = !!avatarUrl;
      }
      if (imgEl) {
        if (avatarUrl) {
          if (imgEl.getAttribute('src') !== avatarUrl) imgEl.setAttribute('src', avatarUrl);
          imgEl.hidden = false;
        } else {
          imgEl.removeAttribute('src');
          imgEl.hidden = true;
        }
      }
      if (remBtn) remBtn.hidden = !avatarUrl;

      document.getElementById('profName').textContent = name;
      document.getElementById('profEmail').textContent = user.email || '';

      const roleBadge = document.getElementById('profRoleBadge');
      if (roleBadge) {
        if (role && role !== 'reader') {
          roleBadge.textContent = role;
          roleBadge.className = 'badge canon';
          roleBadge.hidden = false;
        } else {
          roleBadge.hidden = true;
        }
      }

      const bioPrev = document.getElementById('profBioPreview');
      if (bioPrev) {
        bioPrev.textContent = bio;
        bioPrev.hidden = !bio;
      }

      const pn = document.getElementById('profNewName');
      if (pn && document.activeElement !== pn) pn.value = name;
      const pb = document.getElementById('profBio');
      const pbc = document.getElementById('profBioCount');
      if (pb && document.activeElement !== pb) pb.value = bio;
      if (pbc) pbc.textContent = `${(pb ? pb.value : bio).length} / 300`;

      // Reader Stats from localStorage
      let chCount = 0, bmCount = 0, noteCount = 0;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          if (k.startsWith('lom-pos-')) chCount += Object.keys(JSON.parse(localStorage.getItem(k) || '{}')).length;
          else if (k.startsWith('lom-bm-')) bmCount += (JSON.parse(localStorage.getItem(k) || '[]')).length;
          else if (k.startsWith('lom-notes-')) noteCount += (JSON.parse(localStorage.getItem(k) || '[]')).length;
        }
      } catch {}
      const sc = document.getElementById('statChRead');
      const sb = document.getElementById('statBms');
      const sn = document.getElementById('statNotes');
      if (sc) sc.textContent = String(chCount);
      if (sb) sb.textContent = String(bmCount);
      if (sn) sn.textContent = String(noteCount);
    } else {
      titleEl.textContent = 'Sign in to Land of Myths';
      subEl.textContent = 'Join discussions across chapters and lore entries.';
      tabs.hidden = false; form.hidden = false; oauth.hidden = true; prof.hidden = true;
      if (!enabled) {
        setNotice('Reader accounts connect through Supabase. Add your Project URL and public anonKey in config.js (see SUPABASE_SETUP.md) to activate sign-in.');
      } else {
        oauth.hidden = false;
        detectOAuthProviders().then(ext => {
          ['google', 'github', 'facebook', 'spotify'].forEach(p => {
            const btn = oauth.querySelector(`[data-oauth="${p}"]`);
            if (btn) btn.title = ext[p] ? `Continue with ${p}` : `Requires enabling ${p} OAuth in Supabase Dashboard`;
          });
        });
      }
    }
  }

  const cForm = document.getElementById('cmtForm');
  const cCta = document.getElementById('cmtSigninCta');
  const cBan = document.getElementById('cmtBanner');
  if (cForm && cCta) {
    if (!enabled) {
      cForm.hidden = true;
      cCta.hidden = true;
      if (cBan) {
        cBan.hidden = false;
        cBan.textContent = 'Chapter & lore discussions activate once Supabase url and anonKey are set in config.js (see SUPABASE_SETUP.md).';
      }
    } else {
      if (cBan) cBan.hidden = true;
      cForm.hidden = !user;
      cCta.hidden = !!user;
    }
  }

  document.dispatchEvent(new CustomEvent('th:auth', { detail: { user } }));
}

export async function getAuthContext() {
  const cfg = getCfg();
  const s = await ensureFreshSession();
  let role = '';
  if (s?.user?.id && cfg.enabled) {
    const p = await loadMyProfile(s.user.id);
    role = p?.role || '';
  }
  return { ...cfg, session: s, role };
}

export function getProfileHelpers() {
  return {
    getCfg,
    loadSession,
    saveSession,
    displayName,
    sbFetch,
    ensureFreshSession,
    loadMyProfile,
    upsertProfileRow,
    resizeAvatarToJpegBlob,
    censorObsceneText,
    myProfileCache,
    syncAuthUI
  };
}

export function openAuthModal(mode = 'signin') {
  const modal = document.getElementById('authModal');
  if (!modal) return;
  const user = loadSession()?.user || null;
  if (user) {
    setNotice('');
  } else {
    setAuthMode(mode);
  }
  modal.hidden = false;
  syncAuthUI();
}

export function initAuthModal() {
  const modal = document.getElementById('authModal');
  if (!modal) return;
  const authGate = createBotGate(document.getElementById('authBotGate'));

  // Handle OAuth / Password Recovery hash redirect if present
  if (location.hash.includes('access_token=')) {
    const p = new URLSearchParams(location.hash.slice(1));
    const at = p.get('access_token');
    const rt = p.get('refresh_token') || '';
    const hashType = p.get('type') || '';
    const { url, key, enabled } = getCfg();
    if (at && enabled) {
      fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${at}` } })
        .then(r => r.ok ? r.json() : null)
        .then(u => {
          if (!u?.id) return;
          saveSession({
            access_token: at,
            refresh_token: rt,
            expires_at: Math.floor(Date.now() / 1000) + parseInt(p.get('expires_in') || '3600', 10),
            user: u
          });
          syncAuthUI();
          if (hashType === 'recovery') {
            sessionStorage.setItem('lom-pw-recovery', '1');
            location.hash = '#/profile';
            toast('Recovery verified — set your new password below.');
          } else {
            location.hash = '#/profile';
            toast(`Signed in as ${displayName(u)}`);
          }
        }).catch(() => {});
    }
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-auth-open]')) {
      e.preventDefault();
      if (loadSession()?.user) {
        modal.hidden = true;
        location.hash = '#/profile';
      } else {
        authGate.reset();
        openAuthModal('signin');
      }
    }
    if (e.target.closest('[data-auth-close]')) { modal.hidden = true; setNotice(''); }
  });

  document.getElementById('authTabs')?.addEventListener('click', e => {
    const b = e.target.closest('[data-auth-tab]');
    if (b) { setAuthMode(b.getAttribute('data-auth-tab')); authGate.reset(); }
  });

  document.getElementById('authForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const { enabled, captchaSiteKey } = getCfg();
    if (!enabled) { setNotice('Add Supabase url and anonKey in config.js first.', 'err'); return; }
    if (!authGate.isReady()) {
      setNotice('Please complete the connection verification check first.', 'err');
      return;
    }
    const email = document.getElementById('authEmail').value.trim();
    const pass = document.getElementById('authPass').value;
    const dname = document.getElementById('authName').value.trim();
    const submitBtn = document.getElementById('authSubmit');
    submitBtn.disabled = true;
    setNotice('');

    try {
      const capTok = authGate.getCaptchaToken();
      if (!captchaSiteKey) {
        const vRes = await sbFetch('/functions/v1/verify-connection', {
          method: 'POST',
          body: JSON.stringify(authGate.payload('auth_' + authMode))
        });
        const vJson = await vRes.json().catch(() => ({}));
        if (!vRes.ok) throw new Error(vJson.error || 'Connection verification failed.');
      }
      const secMeta = capTok ? { gotrue_meta_security: { captcha_token: capTok } } : {};

      if (authMode === 'reset') {
        const redir = `${location.origin}${location.pathname}`;
        const r = await sbFetch(`/auth/v1/recover?redirect_to=${encodeURIComponent(redir)}`, {
          method: 'POST',
          body: JSON.stringify(Object.assign({ email }, secMeta))
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.msg || d.error_description || 'Could not send reset email.');
        setNotice(`Reset email requested for ${email}. Check Inbox & Spam (if using default Supabase mail, wait a few minutes or note the 2/hr limit).`, 'ok');
      } else if (authMode === 'signup') {
        const r = await sbFetch('/auth/v1/signup', {
          method: 'POST',
          body: JSON.stringify(Object.assign({ email, password: pass, data: { display_name: dname } }, secMeta))
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.msg || d.error_description || 'Sign-up failed.');
        if (d.access_token) {
          saveSession({
            access_token: d.access_token,
            refresh_token: d.refresh_token || '',
            expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
            user: d.user
          });
          syncAuthUI();
          modal.hidden = true;
          location.hash = '#/profile';
          toast(`Welcome, ${displayName(d.user)}`);
        } else {
          setNotice(`Account created! Check ${email} to confirm before signing in.`, 'ok');
        }
      } else {
        const r = await sbFetch('/auth/v1/token?grant_type=password', {
          method: 'POST',
          body: JSON.stringify(Object.assign({ email, password: pass }, secMeta))
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error_description || d.msg || 'Invalid email or password.');
        saveSession({
          access_token: d.access_token,
          refresh_token: d.refresh_token || '',
          expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
          user: d.user
        });
        syncAuthUI();
        modal.hidden = true;
        location.hash = '#/profile';
        toast(`Signed in as ${displayName(d.user)}`);
      }
    } catch (err) {
      setNotice(err.message, 'err');
    } finally {
      authGate.reset();
      submitBtn.disabled = false;
    }
  });

  document.querySelectorAll('[data-oauth]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const { url, enabled } = getCfg();
      if (!enabled) return;
      const prov = btn.getAttribute('data-oauth');
      const ext = await detectOAuthProviders();
      if (!ext[prov]) {
        const label = prov.charAt(0).toUpperCase() + prov.slice(1);
        setNotice(`${label} sign-in needs ${label} OAuth (Client ID & Secret) enabled in Supabase Dashboard → Authentication → Providers.`, 'err');
        return;
      }
      const redir = `${location.origin}${location.pathname}`;
      location.href = `${url}/auth/v1/authorize?provider=${encodeURIComponent(prov)}&redirect_to=${encodeURIComponent(redir)}`;
    });
  });

  const profBioEl = document.getElementById('profBio');
  const profBioCountEl = document.getElementById('profBioCount');
  profBioEl?.addEventListener('input', () => {
    if (profBioCountEl) profBioCountEl.textContent = `${profBioEl.value.length} / 300`;
  });

  const avatarFileEl = document.getElementById('profAvatarFile');
  const avatarPickBtn = document.getElementById('profAvatarPick');
  const avatarRemBtn = document.getElementById('profAvatarRemove');

  avatarPickBtn?.addEventListener('click', () => avatarFileEl?.click());

  avatarFileEl?.addEventListener('change', async () => {
    const file = avatarFileEl.files?.[0];
    avatarFileEl.value = '';
    if (!file || !getCfg().enabled) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice('Image must be 2 MB or smaller.', 'err');
      return;
    }
    if (avatarPickBtn) { avatarPickBtn.disabled = true; avatarPickBtn.textContent = 'Uploading…'; }
    setNotice('');
    try {
      const s = await ensureFreshSession();
      if (!s) throw new Error('Please sign in again.');
      const blob = await resizeAvatarToJpegBlob(file, 256);
      const { url, key } = getCfg();
      const objPath = `${encodeURIComponent(s.user.id)}/avatar.jpg`;
      const up = await fetch(`${url}/storage/v1/object/avatars/${objPath}`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${s.access_token}`,
          'x-upsert': 'true',
          'Content-Type': 'image/jpeg'
        },
        body: blob
      });
      if (!up.ok) {
        const errD = await up.json().catch(() => ({}));
        throw new Error(errD?.message || errD?.error || 'Could not upload profile picture.');
      }
      const publicUrl = `${url}/storage/v1/object/public/avatars/${objPath}?v=${Date.now()}`;
      const r = await sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${s.access_token}` },
        body: JSON.stringify({ data: { avatar_url: publicUrl } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Could not save profile picture.');
      s.user = d;
      saveSession(s);
      await upsertProfileRow(s.access_token, {
        id: s.user.id,
        display_name: displayName(s.user),
        avatar_url: publicUrl
      });
      syncAuthUI();
      setNotice('Profile picture updated.', 'ok');
    } catch (err) {
      setNotice(err.message || 'Upload failed.', 'err');
    } finally {
      if (avatarPickBtn) { avatarPickBtn.disabled = false; avatarPickBtn.textContent = 'Upload photo'; }
    }
  });

  avatarRemBtn?.addEventListener('click', async () => {
    if (!getCfg().enabled) return;
    avatarRemBtn.disabled = true;
    setNotice('');
    try {
      const s = await ensureFreshSession();
      if (!s) throw new Error('Please sign in again.');
      const { url, key } = getCfg();
      const objPath = `${encodeURIComponent(s.user.id)}/avatar.jpg`;
      fetch(`${url}/storage/v1/object/avatars/${objPath}`, {
        method: 'DELETE',
        headers: { apikey: key, Authorization: `Bearer ${s.access_token}` }
      }).catch(() => {});
      const r = await sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${s.access_token}` },
        body: JSON.stringify({ data: { avatar_url: '' } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Could not remove profile picture.');
      s.user = d;
      saveSession(s);
      await upsertProfileRow(s.access_token, {
        id: s.user.id,
        display_name: displayName(s.user),
        avatar_url: ''
      });
      syncAuthUI();
      setNotice('Profile picture removed.', 'ok');
    } catch (err) {
      setNotice(err.message || 'Could not remove photo.', 'err');
    } finally {
      avatarRemBtn.disabled = false;
    }
  });

  document.getElementById('profForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const rawName = document.getElementById('profNewName').value.trim();
    const rawBio = (document.getElementById('profBio')?.value || '').trim().slice(0, 300);
    const newName = censorObsceneText(rawName).text;
    const newBio = censorObsceneText(rawBio).text;
    if (!newName || !getCfg().enabled) return;
    const saveBtn = document.getElementById('profSaveBtn');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }
    try {
      const s = await ensureFreshSession();
      if (!s) throw new Error('Please sign in again.');
      const r = await sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${s.access_token}` },
        body: JSON.stringify({ data: { display_name: newName, bio: newBio } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Could not update profile.');
      s.user = d;
      saveSession(s);
      await upsertProfileRow(s.access_token, {
        id: s.user.id,
        display_name: newName,
        bio: newBio
      });
      syncAuthUI();
      setNotice('Profile saved.', 'ok');
    } catch (err) {
      setNotice(err.message, 'err');
    } finally {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save profile'; }
    }
  });

  document.getElementById('profSyncBtn')?.addEventListener('click', async e => {
    if (!getCfg().enabled) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Syncing…';
    try {
      const s = await ensureFreshSession();
      if (!s) throw new Error('Please sign in again.');
      const snapshot = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.startsWith('lom-pos-') || k.startsWith('lom-bm-') || k.startsWith('lom-rx-')) {
          snapshot[k] = localStorage.getItem(k);
        }
      }
      // Merge any existing cloud snapshot keys not present locally
      const cloud = s.user?.user_metadata?.reader_sync || {};
      for (const [k, v] of Object.entries(cloud)) {
        if (!snapshot[k] && typeof v === 'string') {
          localStorage.setItem(k, v);
          snapshot[k] = v;
        }
      }
      const r = await sbFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${s.access_token}` },
        body: JSON.stringify({ data: { reader_sync: snapshot } })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.msg || 'Sync failed.');
      s.user = d;
      saveSession(s);
      syncAuthUI();
      setNotice('Bookmarks & reading progress synced to cloud.', 'ok');
    } catch (err) {
      setNotice(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = '☁ Sync';
    }
  });

  document.getElementById('authSignOut')?.addEventListener('click', () => {
    const s = loadSession();
    if (s?.user?.id) delete myProfileCache[s.user.id];
    if (getCfg().enabled && s?.access_token) {
      sbFetch('/auth/v1/logout', { method: 'POST', headers: { Authorization: `Bearer ${s.access_token}` } }).catch(() => {});
    }
    saveSession(null);
    syncAuthUI();
    modal.hidden = true;
    toast('Signed out');
  });

  ensureFreshSession().then(syncAuthUI);
}

// ==========================================================================
// Comments Block HTML + Mounter
// ==========================================================================
const CMT_EMOJIS = [
  '❤️', '🔥', '✨', '😭', '😱', '🤯', '👏', '🫡', '💀', '🥀', '🌙', '⚔️',
  '😂', '🥹', '😎', '🤔', '😤', '🥺', '😈', '🤫', '👀', '🙏', '💯', '👑',
  '📖', '📜', '🕯️', '👁️', '🪶', '🩸', '🌌', '⭐', '🌑', '🗝️', '🎭', '⚡'
];

const CMT_GIFS = [
  { label: 'Mind Blown', url: 'https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/giphy.gif' },
  { label: 'Applause', url: 'https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/giphy.gif' },
  { label: 'Shocked', url: 'https://media.giphy.com/media/PUBxelwT57jsQ/giphy.gif' },
  { label: 'Popcorn', url: 'https://media.giphy.com/media/tFK8urY6XHj2w/giphy.gif' },
  { label: 'Crying', url: 'https://media.giphy.com/media/d2lcHJTG5Tscg/giphy.gif' },
  { label: 'Suspicious', url: 'https://media.giphy.com/media/ANbD1CCdA3iI8/giphy.gif' },
  { label: 'Salute', url: 'https://media.giphy.com/media/l4pMattUYTTM7qpIk/giphy.gif' },
  { label: 'Plot Twist', url: 'https://media.giphy.com/media/3o7btPCcdNniyf0ArS/giphy.gif' }
];

function renderCommentBodyHtml(rawBody) {
  const gifs = [];
  const textOnly = String(rawBody || '').replace(/\[gif:(https:\/\/[^\s\]]+)\]/gi, (_, u) => {
    if (gifs.length < 2) gifs.push(u);
    return '';
  }).trim();
  const safeText = textOnly ? esc(censorObsceneText(textOnly).text) : '';
  const gifsHtml = gifs.map(u => `<div class="cmt-gif-wrap"><img class="cmt-gif" src="${esc(u)}" alt="Reaction GIF" loading="lazy" onerror="this.parentElement.innerHTML='<span class=muted style=font-size:.76rem>[GIF unavailable]</span>'"></div>`).join('');
  return `${safeText}${gifsHtml}`;
}

export function commentsHtml(pageId, bookKey = '', heading = 'Reader Discussion') {
  return `
    <section class="cmt-wrap" id="comments" data-page-id="${esc(pageId)}" data-book-key="${esc(bookKey)}" aria-labelledby="cmtHeading">
      <div class="cmt-head">
        <div>
          <div class="eyebrow" style="margin-bottom:4px">Discussion</div>
          <h2 id="cmtHeading">${esc(heading)} <span class="badge" id="cmtCount">0</span></h2>
        </div>
        <div class="cmt-tools">
          <button type="button" class="cmt-acct-pill shadow-pierce-btn" id="shadowPierceBtn" title="Shadow Perk: Reveal all spoilers">🗡 Reveal Spoilers</button>
          <div class="cmt-sort" role="group" aria-label="Sort comments">
            <button type="button" class="on" data-cmt-sort="newest">Newest</button>
            <button type="button" data-cmt-sort="top">Top</button>
            <button type="button" data-cmt-sort="oldest">Oldest</button>
          </div>
          <button type="button" class="cmt-acct-pill" data-auth-open>
            <span class="acct-lbl">Sign in</span>
          </button>
        </div>
      </div>

      <div class="cmt-banner" id="cmtBanner" hidden></div>

      <form class="cmt-compose" id="cmtForm" hidden>
        <div id="cmtReplyBar" hidden style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:.82rem;color:var(--accent-2)">
          <span>Replying to <strong id="cmtReplyTo"></strong></span>
          <button type="button" id="cmtCancelReply" style="background:none;border:0;color:var(--dim);cursor:pointer">&times;</button>
        </div>
        <textarea id="cmtInput" rows="3" maxlength="2000" placeholder="Share a thought, theory, or reaction…"></textarea>
        <div class="cmt-gif-preview" id="cmtGifPreview" hidden>
          <img id="cmtGifPreviewImg" src="" alt="Selected GIF">
          <span id="cmtGifPreviewLbl">GIF attached</span>
          <button type="button" class="btn-sm ghost" id="cmtGifClear">✕ Remove</button>
        </div>
        <div class="cmt-compose-foot">
          <label class="cmt-spoiler-chk">
            <input type="checkbox" id="cmtSpoiler">
            <span>Contains spoilers</span>
          </label>
          <button type="button" class="btn-sm ghost" id="cmtEmojiBtn" title="Insert emoji">😊 Emoji</button>
          <button type="button" class="btn-sm ghost" id="cmtGifBtn" title="Attach GIF">GIF</button>
          <span class="cmt-char" id="cmtChar">0 / 2000</span>
          <button type="submit" class="btn-sm primary" id="cmtSend">Post comment</button>
        </div>
        <div class="cmt-picker" id="cmtEmojiPanel" hidden>
          <div class="cmt-emoji-grid">
            ${CMT_EMOJIS.map(em => `<button type="button" class="cmt-emoji-btn" data-emoji="${em}">${em}</button>`).join('')}
          </div>
        </div>
        <div class="cmt-picker" id="cmtGifPanel" hidden>
          <div class="cmt-gif-bar">
            <input type="search" id="cmtGifSearch" placeholder="Filter GIFs (e.g. Mind Blown, Crying)…">
            <input type="url" id="cmtGifUrl" placeholder="Or paste https://… GIF URL">
            <button type="button" class="btn-sm ghost" id="cmtGifUrlAdd">Attach</button>
          </div>
          <div class="cmt-gif-grid" id="cmtGifGrid">
            ${CMT_GIFS.map(g => `
              <button type="button" class="cmt-gif-card" data-gif-url="${esc(g.url)}" data-gif-lbl="${esc(g.label)}">
                <img src="${esc(g.url)}" alt="${esc(g.label)}" loading="lazy">
                <span>${esc(g.label)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </form>

      <div class="cmt-signin-cta" id="cmtSigninCta" hidden>
        <span>Sign in to join the conversation or reply to readers.</span>
        <button type="button" class="btn-sm primary" data-auth-open>Sign in / Create account</button>
      </div>

      <div class="cmt-list" id="cmtList">
        <div class="cmt-empty">Loading discussion…</div>
      </div>
    </section>
  `;
}

export function mountComments() {
  const wrap = document.getElementById('comments');
  if (!wrap) return;
  const { enabled } = getCfg();
  const pageId = wrap.getAttribute('data-page-id');
  const bookKey = wrap.getAttribute('data-book-key') || '';
  const listEl = document.getElementById('cmtList');
  const countEl = document.getElementById('cmtCount');
  const cInput = document.getElementById('cmtInput');
  const cChar = document.getElementById('cmtChar');
  const cForm = document.getElementById('cmtForm');
  const cSend = document.getElementById('cmtSend');
  const cSpoiler = document.getElementById('cmtSpoiler');
  const replyBar = document.getElementById('cmtReplyBar');
  const replyTo = document.getElementById('cmtReplyTo');

  let sortMode = 'newest';
  let replyParentId = null;
  let likedIds = {};
  let loadedRows = [];
  let selectedGif = '';

  syncAuthUI();

  const emojiBtn = document.getElementById('cmtEmojiBtn');
  const gifBtn = document.getElementById('cmtGifBtn');
  const emojiPanel = document.getElementById('cmtEmojiPanel');
  const gifPanel = document.getElementById('cmtGifPanel');
  const gifPreview = document.getElementById('cmtGifPreview');
  const gifPreviewImg = document.getElementById('cmtGifPreviewImg');
  const gifPreviewLbl = document.getElementById('cmtGifPreviewLbl');
  const gifSearch = document.getElementById('cmtGifSearch');
  const gifUrlIn = document.getElementById('cmtGifUrl');

  function setSelectedGif(url, lbl = 'GIF attached') {
    selectedGif = url || '';
    if (gifPreview && gifPreviewImg) {
      if (selectedGif) {
        gifPreviewImg.src = selectedGif;
        if (gifPreviewLbl) gifPreviewLbl.textContent = lbl;
        gifPreview.hidden = false;
      } else {
        gifPreviewImg.removeAttribute('src');
        gifPreview.hidden = true;
      }
    }
  }

  emojiBtn?.addEventListener('click', () => {
    const next = emojiPanel.hidden;
    emojiPanel.hidden = !next;
    if (gifPanel) gifPanel.hidden = true;
  });
  gifBtn?.addEventListener('click', () => {
    const next = gifPanel.hidden;
    gifPanel.hidden = !next;
    if (emojiPanel) emojiPanel.hidden = true;
  });
  document.getElementById('cmtGifClear')?.addEventListener('click', () => setSelectedGif(''));

  emojiPanel?.addEventListener('click', e => {
    const b = e.target.closest('[data-emoji]');
    if (!b || !cInput) return;
    const em = b.getAttribute('data-emoji');
    const start = cInput.selectionStart ?? cInput.value.length;
    const end = cInput.selectionEnd ?? cInput.value.length;
    cInput.value = cInput.value.slice(0, start) + em + cInput.value.slice(end);
    const pos = start + em.length;
    cInput.focus();
    cInput.setSelectionRange(pos, pos);
    if (cChar) cChar.textContent = `${cInput.value.length} / 2000`;
  });

  gifSearch?.addEventListener('input', () => {
    const q = gifSearch.value.trim().toLowerCase();
    document.querySelectorAll('#cmtGifGrid .cmt-gif-card').forEach(card => {
      const lbl = (card.getAttribute('data-gif-lbl') || '').toLowerCase();
      card.hidden = !!(q && !lbl.includes(q));
    });
  });

  document.getElementById('cmtGifGrid')?.addEventListener('click', e => {
    const card = e.target.closest('[data-gif-url]');
    if (!card) return;
    setSelectedGif(card.getAttribute('data-gif-url'), card.getAttribute('data-gif-lbl') || 'GIF attached');
    if (gifPanel) gifPanel.hidden = true;
  });

  document.getElementById('cmtGifUrlAdd')?.addEventListener('click', () => {
    const raw = (gifUrlIn?.value || '').trim();
    if (!/^https:\/\/[^\s\]]+$/i.test(raw)) {
      toast('Enter a valid https:// GIF URL');
      return;
    }
    setSelectedGif(raw, 'Custom GIF');
    if (gifUrlIn) gifUrlIn.value = '';
    if (gifPanel) gifPanel.hidden = true;
  });

  cInput?.addEventListener('input', () => {
    if (cChar) cChar.textContent = `${cInput.value.length} / 2000`;
  });
  document.getElementById('cmtCancelReply')?.addEventListener('click', () => {
    replyParentId = null;
    if (replyBar) replyBar.hidden = true;
  });

  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }
    catch { return ''; }
  }

  function render() {
    if (countEl) countEl.textContent = String(loadedRows.length);
    if (!loadedRows.length) {
      listEl.innerHTML = enabled
        ? '<div class="cmt-empty">No comments yet. Be the first to leave a note.</div>'
        : '<div class="cmt-empty">Comments will appear here once Supabase is connected in config.js.</div>';
      return;
    }
    const uid = loadSession()?.user?.id || null;
    const myRole = uid ? (myProfileCache[uid]?.role || '') : '';
    const isMod = myRole === 'author' || myRole === 'moderator';
    const parents = loadedRows.filter(r => !r.parent_id);
    const repliesByParent = {};
    for (const r of loadedRows) {
      if (r.parent_id) (repliesByParent[r.parent_id] = repliesByParent[r.parent_id] || []).push(r);
    }
    parents.sort((a, b) => {
      if (sortMode === 'top') return (b.likes_count || 0) - (a.likes_count || 0) || b.created_at.localeCompare(a.created_at);
      if (sortMode === 'oldest') return a.created_at.localeCompare(b.created_at);
      return b.created_at.localeCompare(a.created_at);
    });

    const card = (c, isReply) => {
      const liked = !!likedIds[c.id];
      const role = c.author_role && c.author_role !== 'reader' ? `<span class="badge canon">${esc(c.author_role)}</span>` : '';
      const ini = (c.author_name || 'R').charAt(0).toUpperCase();
      const av = c.author_avatar
        ? `<span class="cmt-av" data-cmt-prof="${esc(c.id)}" title="${esc(c.author_bio || c.author_name)}"><img src="${esc(c.author_avatar)}" alt="" onerror="this.remove()"></span>`
        : `<span class="cmt-av" data-cmt-prof="${esc(c.id)}" title="${esc(c.author_bio || c.author_name)}">${esc(ini)}</span>`;
      const sp = c.is_spoiler ? '<span class="badge proposed" data-reveal style="cursor:pointer;margin-bottom:6px">Spoiler · click to reveal</span>' : '';
      const editBtn = uid && (c.user_id === uid || isMod) ? `<button type="button" class="cmt-act" data-cmt-edit="${esc(c.id)}">Edit</button>` : '';
      const del = uid && (c.user_id === uid || isMod) ? `<button type="button" class="cmt-act" data-cmt-del="${esc(c.id)}">Delete</button>` : '';
      const rep = !isReply ? `<button type="button" class="cmt-act" data-cmt-reply="${esc(c.id)}" data-cmt-author="${esc(c.author_name)}">Reply</button>` : '';
      const safeBody = censorObsceneText(c.body).text;
      return `
        <article class="cmt-item${isReply ? ' is-reply' : ''}">
          <div class="cmt-meta">
            ${av}
            <span class="cmt-author" data-cmt-prof="${esc(c.id)}" title="${esc(c.author_bio || '')}">${esc(c.author_name)}</span>${role}
            <span class="cmt-time">${esc(fmtDate(c.created_at))}</span>
          </div>
          ${sp}
          <div class="cmt-body${c.is_spoiler ? ' spoiler-hidden' : ''}">${renderCommentBodyHtml(c.body)}</div>
          <div class="cmt-actions">
            <button type="button" class="cmt-act${liked ? ' liked' : ''}" data-cmt-like="${esc(c.id)}">♥ ${c.likes_count || 0}</button>
            ${rep}${editBtn}${del}
          </div>
        </article>
      `;
    };

    const html = [];
    for (const p of parents) {
      html.push(card(p, false));
      const kids = (repliesByParent[p.id] || []).slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
      for (const k of kids) html.push(card(k, true));
    }
    listEl.innerHTML = html.join('');
  }

  async function load() {
    if (!enabled) { render(); return; }
    try {
      const r = await sbFetch(`/rest/v1/comments?page_id=eq.${encodeURIComponent(pageId)}&select=id,page_id,parent_id,user_id,author_name,body,is_spoiler,likes_count,created_at&order=created_at.desc`);
      if (!r.ok) throw new Error('load failed');
      const rows = await r.json();
      loadedRows = Array.isArray(rows) ? rows : [];
      const uids = [...new Set(loadedRows.map(x => x.user_id).filter(Boolean))];
      const s = loadSession();
      const [roles, likes] = await Promise.all([
        uids.length ? sbFetch(`/rest/v1/profiles?id=in.(${uids.join(',')})&select=id,role,avatar_url,bio`).then(x => x.ok ? x.json() : []).catch(() => []) : Promise.resolve([]),
        s?.user && loadedRows.length
          ? sbFetch(`/rest/v1/comment_likes?user_id=eq.${encodeURIComponent(s.user.id)}&comment_id=in.(${loadedRows.map(x => x.id).join(',')})&select=comment_id`, {
              headers: { Authorization: `Bearer ${s.access_token}` }
            }).then(x => x.ok ? x.json() : []).catch(() => [])
          : Promise.resolve([])
      ]);
      const profMap = Object.fromEntries((roles || []).map(p => [p.id, p]));
      loadedRows.forEach(row => {
        const p = profMap[row.user_id];
        row.author_role = p?.role || '';
        row.author_avatar = p?.avatar_url || '';
        row.author_bio = p?.bio || '';
      });
      likedIds = Object.fromEntries((likes || []).map(l => [l.comment_id, true]));
      render();
    } catch {
      listEl.innerHTML = '<div class="cmt-empty">Could not load comments right now.</div>';
    }
  }

  wrap.querySelectorAll('[data-cmt-sort]').forEach(btn => {
    btn.addEventListener('click', () => {
      sortMode = btn.getAttribute('data-cmt-sort');
      wrap.querySelectorAll('[data-cmt-sort]').forEach(b => b.classList.toggle('on', b === btn));
      render();
    });
  });

  document.getElementById('shadowPierceBtn')?.addEventListener('click', () => {
    listEl.querySelectorAll('.cmt-body.spoiler-hidden').forEach(el => el.classList.remove('spoiler-hidden'));
    listEl.querySelectorAll('[data-reveal]').forEach(el => el.remove());
    toast('🗡 All spoilers revealed');
  });

  cForm?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!enabled) return;
    const rawText = cInput.value.trim();
    if (!rawText && !selectedGif) return;
    const { text: cleanText, censored } = censorObsceneText(rawText);
    const body = selectedGif
      ? (cleanText ? `${cleanText}\n[gif:${selectedGif}]` : `[gif:${selectedGif}]`)
      : cleanText;
    cSend.disabled = true;
    try {
      const s = await ensureFreshSession();
      if (!s) { openAuthModal('signin'); return; }
      const r = await sbFetch('/rest/v1/comments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${s.access_token}`, Prefer: 'return=representation' },
        body: JSON.stringify({
          page_id: pageId, book_key: bookKey, parent_id: replyParentId || null,
          user_id: s.user.id, author_name: displayName(s.user), body,
          is_spoiler: !!cSpoiler?.checked
        })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.message || 'Could not post comment.');
      cInput.value = '';
      setSelectedGif('');
      if (emojiPanel) emojiPanel.hidden = true;
      if (gifPanel) gifPanel.hidden = true;
      if (cChar) cChar.textContent = '0 / 2000';
      if (cSpoiler) cSpoiler.checked = false;
      replyParentId = null;
      if (replyBar) replyBar.hidden = true;
      await load();
      toast(censored ? 'Comment posted (obscene language censored)' : 'Comment posted');
    } catch (err) {
      toast(err.message);
    } finally {
      cSend.disabled = false;
    }
  });

  listEl.addEventListener('click', async e => {
    const sp = e.target.closest('[data-reveal], .cmt-body.spoiler-hidden');
    if (sp) {
      const cardEl = sp.closest('.cmt-item');
      cardEl?.querySelector('.cmt-body')?.classList.remove('spoiler-hidden');
      cardEl?.querySelector('[data-reveal]')?.remove();
      return;
    }
    const rBtn = e.target.closest('[data-cmt-reply]');
    if (rBtn) {
      if (!loadSession()) { openAuthModal('signin'); return; }
      replyParentId = rBtn.getAttribute('data-cmt-reply');
      if (replyTo) replyTo.textContent = rBtn.getAttribute('data-cmt-author') || 'reader';
      if (replyBar) replyBar.hidden = false;
      cInput?.focus();
      return;
    }
    const lBtn = e.target.closest('[data-cmt-like]');
    if (lBtn) {
      const cid = lBtn.getAttribute('data-cmt-like');
      const s = await ensureFreshSession();
      if (!s || !enabled) { openAuthModal('signin'); return; }
      const was = !!likedIds[cid];
      const r = was
        ? await sbFetch(`/rest/v1/comment_likes?comment_id=eq.${encodeURIComponent(cid)}&user_id=eq.${encodeURIComponent(s.user.id)}`, {
            method: 'DELETE', headers: { Authorization: `Bearer ${s.access_token}` }
          })
        : await sbFetch('/rest/v1/comment_likes', {
            method: 'POST', headers: { Authorization: `Bearer ${s.access_token}` },
            body: JSON.stringify({ comment_id: cid, user_id: s.user.id })
          });
      if (r.ok) {
        likedIds[cid] = !was;
        loadedRows.forEach(row => {
          if (row.id === cid) row.likes_count = Math.max(0, (row.likes_count || 0) + (was ? -1 : 1));
        });
        render();
      }
      return;
    }
    const pBtn = e.target.closest('[data-cmt-prof]');
    if (pBtn) {
      const cid = pBtn.getAttribute('data-cmt-prof');
      const row = loadedRows.find(x => x.id === cid);
      if (row) {
        const bioTxt = row.author_bio ? ` — "${row.author_bio}"` : '';
        const roleTxt = row.author_role && row.author_role !== 'reader' ? ` [${row.author_role}]` : '';
        toast(`${row.author_name}${roleTxt}${bioTxt || ' (Reader)'}`);
      }
      return;
    }
    const eBtn = e.target.closest('[data-cmt-edit]');
    if (eBtn) {
      const editId = eBtn.getAttribute('data-cmt-edit');
      const row = loadedRows.find(x => x.id === editId);
      if (!row) return;
      const updated = prompt('Edit your comment:', row.body || '');
      if (updated === null) return;
      const trimmed = updated.trim();
      if (!trimmed) return;
      const { text, censored } = censorObsceneText(trimmed);
      const s = await ensureFreshSession();
      if (!s || !enabled) return;
      const r = await sbFetch(`/rest/v1/comments?id=eq.${encodeURIComponent(editId)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${s.access_token}` },
        body: JSON.stringify({ body: text })
      });
      if (r.ok) {
        row.body = text;
        render();
        toast(censored ? 'Comment updated (obscene language censored)' : 'Comment updated');
      } else {
        toast('Could not update comment.');
      }
      return;
    }
    const dBtn = e.target.closest('[data-cmt-del]');
    if (dBtn && confirm('Delete this comment?')) {
      const delId = dBtn.getAttribute('data-cmt-del');
      const s = await ensureFreshSession();
      if (!s || !enabled) return;
      const r = await sbFetch(`/rest/v1/comments?id=eq.${encodeURIComponent(delId)}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${s.access_token}` }
      });
      if (r.ok) {
        loadedRows = loadedRows.filter(row => row.id !== delId && row.parent_id !== delId);
        render();
        toast('Comment deleted');
      }
    }
  });

  load();
}

// ==========================================================================
// Newsletter Subscription Block (Supabase REST)
// ==========================================================================
export function newsletterHtml(bookScope = 'all', title = 'Follow the Library Dispatch') {
  const feedHref = bookScope === 'all' ? 'feed.xml' : `${bookScope}/feed.xml`;
  return `
    <section class="panel nl-card" data-nl-scope="${esc(bookScope)}" aria-label="Newsletter and RSS">
      <div>
        <div class="eyebrow" style="margin-bottom:4px">Dispatches &amp; Releases</div>
        <h3>${esc(title)}</h3>
        <p>Get notified when new chapters publish—or follow directly via <a href="${esc(feedHref)}" target="_blank" rel="noopener">Atom / RSS</a> or <a href="https://discord.gg/XD4VFunFCz" target="_blank" rel="noopener noreferrer">Nakshatra Discord</a>.</p>
      </div>
      <form class="nl-form" id="nlForm">
        <input type="email" id="nlEmail" required placeholder="reader@example.com" autocomplete="email" aria-label="Email address for newsletter">
        <button type="submit" class="btn primary" id="nlSubmit">Subscribe</button>
        <div id="nlBotGate" style="width:100%"></div>
        <div class="nl-msg" id="nlMsg" role="status"></div>
      </form>
    </section>
  `;
}

export function mountNewsletter() {
  const card = document.querySelector('[data-nl-scope]');
  const form = document.getElementById('nlForm');
  const emailIn = document.getElementById('nlEmail');
  const btn = document.getElementById('nlSubmit');
  const msgEl = document.getElementById('nlMsg');
  if (!card || !form || !emailIn || !btn || !msgEl) return;

  const nlGate = createBotGate(document.getElementById('nlBotGate'));
  const scope = card.getAttribute('data-nl-scope') || 'all';
  const { enabled } = getCfg();
  const sess = loadSession();
  if (sess?.user?.email && !emailIn.value) emailIn.value = sess.user.email;

  if (!enabled) {
    msgEl.textContent = 'Newsletter activates once Supabase url & anonKey are set in config.js (RSS & Discord work immediately).';
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!getCfg().enabled) {
      msgEl.className = 'nl-msg err';
      msgEl.textContent = 'Connect Supabase in config.js first (see SUPABASE_SETUP.md).';
      return;
    }
    if (!nlGate.isReady()) {
      msgEl.className = 'nl-msg err';
      msgEl.textContent = 'Please complete the connection verification check first.';
      return;
    }
    const email = emailIn.value.trim().toLowerCase();
    if (!email) return;
    btn.disabled = true;
    msgEl.className = 'nl-msg';
    msgEl.textContent = 'Verifying connection & subscribing…';

    try {
      const s = await ensureFreshSession();
      const headers = {};
      if (s?.access_token) headers.Authorization = `Bearer ${s.access_token}`;
      const r = await sbFetch('/functions/v1/verify-connection', {
        method: 'POST',
        headers,
        body: JSON.stringify(Object.assign(nlGate.payload('newsletter'), {
          email,
          book_scope: scope
        }))
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(d?.error || d?.message || 'Subscription failed.');
      }
      if (d.status === 'already_subscribed') {
        msgEl.className = 'nl-msg ok';
        msgEl.textContent = 'You are already subscribed for updates.';
        return;
      }
      emailIn.value = '';
      msgEl.className = 'nl-msg ok';
      msgEl.textContent = 'Subscribed! You will hear when new chapters arrive.';
      toast('Subscribed to Land of Myths newsletter');
    } catch (err) {
      msgEl.className = 'nl-msg err';
      msgEl.textContent = err.message || 'Could not subscribe right now.';
    } finally {
      nlGate.reset();
      btn.disabled = false;
    }
  });
}
