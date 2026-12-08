/**
 * auth.js — optional password gate. Active only when APP_PASSWORD is set.
 * Signed (HMAC-SHA256), HTTP-only cookie; no sessions stored server-side.
 */
const crypto = require('crypto');

const PASSWORD = process.env.APP_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET || PASSWORD;
const COOKIE = 'crm_session';
const MAX_AGE_S = 7 * 24 * 3600;

const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const makeToken = () => { const exp = String(Date.now() + MAX_AGE_S * 1000); return exp + '.' + sign(exp); };
function validToken(t) {
  if (!t) return false;
  const [exp, sig] = String(t).split('.');
  return !!sig && Number(exp) > Date.now() && safeEq(sig, sign(exp));
}
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const cookieStr = (val, maxAge) =>
  `${COOKIE}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` + (process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '');

const page = (err) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0D0D0F;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#e5e7eb}
form{width:min(360px,90vw);background:#17171a;border:1px solid #2a2a30;border-radius:12px;padding:32px}
h1{font-size:18px;margin:0 0 4px}p{margin:0 0 20px;color:#9ca3af;font-size:13px}
input{width:100%;padding:11px 12px;border-radius:8px;border:1px solid #33333b;background:#0D0D0F;color:inherit;font-size:14px}
input:focus{outline:2px solid #1D4ED8;border-color:transparent}
button{width:100%;margin-top:14px;padding:11px;border:0;border-radius:8px;background:#1D4ED8;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
button:hover{background:#2563eb}.err{margin-top:12px;color:#f87171;font-size:13px}
</style></head><body><form method="post" action="/login"><h1>CRM</h1><p>Enter the password to continue.</p>
<input type="password" name="password" placeholder="Password" autofocus required autocomplete="current-password">
<button type="submit">Sign in</button>${err ? '<div class="err">Incorrect password.</div>' : ''}</form></body></html>`;

/** Mounts /login, /logout and the guard. No-op when APP_PASSWORD is unset. */
function install(app, express) {
  if (!PASSWORD) return;
  app.get('/login', (req, res) => res.set('Cache-Control', 'no-store').type('html').send(page(req.query.error)));
  app.post('/login', express.urlencoded({ extended: false }), (req, res) => {
    if (safeEq(sign(String(req.body.password || '')), sign(PASSWORD))) {
      res.setHeader('Set-Cookie', cookieStr(makeToken(), MAX_AGE_S));
      return res.redirect('/');
    }
    res.status(401).type('html').send(page(true));
  });
  app.all('/logout', (req, res) => { res.setHeader('Set-Cookie', cookieStr('', 0)); res.redirect('/login'); });
  app.use((req, res, next) => {
    if (validToken(cookies(req)[COOKIE])) return next();
    if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Login required' });
    res.redirect('/login');
  });
}

module.exports = { install };
