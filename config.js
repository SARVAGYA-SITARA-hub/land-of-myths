// Public client-side configuration for Land of Myths (Workspace Version 2).
// SECURITY: Never place a Supabase service_role key here. Only the Project URL
// and public anon/publishable key belong in client-side code with RLS enabled.
window.SITE_AUTH = window.SITE_AUTH || {
  url: "https://sugjmqnjvadvjyroqtda.supabase.co",
  anonKey: "sb_publishable_XtB3Nqwhfu3pxdsE7T_cXg_FT0IUuC2"
};

// Optional Cloudflare Turnstile or hCaptcha public site key for Supabase Auth Attack Protection
// and Turnstile edge verification. When empty, the built-in signed connection verification gate runs.
window.SITE_CAPTCHA = window.SITE_CAPTCHA || {
  provider: "turnstile", // "turnstile" | "hcaptcha"
  siteKey: ""
};

window.SITE_CONFIG = {
  baseUrl: "https://sarvagya-sitara-hub.github.io/land-of-myths",
  discordUrl: "https://discord.gg/XD4VFunFCz",
  discordLabel: "Nakshatra"
};
