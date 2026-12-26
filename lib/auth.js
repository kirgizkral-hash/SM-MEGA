// GitHub ile giriş. Şifreyi ve 6 haneli kodu GitHub kontrol eder; biz şifre saklamayız.
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hmac = (secret) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export const HOURS = 12;

// Ayarlardan biri eksikse kapı kapalı kalır.
export const configured = (env) => Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.ADMIN_GITHUB && env.SESSION_SECRET?.length >= 32);

export const cookie = (request, name) => (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '='))?.slice(name.length + 1) || '';

export const setCookie = (name, value, seconds) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

export async function createSession(env, login, expires = Date.now() + HOURS * 3600000) {
  const body = b64(enc.encode(JSON.stringify({ login, expires })));
  return body + '.' + b64(await crypto.subtle.sign('HMAC', await hmac(env.SESSION_SECRET), enc.encode(body)));
}

export async function validSession(request, env) {
  if (!configured(env)) return false;
  try {
    const [body, signature] = cookie(request, '__Host-oturum').split('.');
    if (!(await crypto.subtle.verify('HMAC', await hmac(env.SESSION_SECRET), unb64(signature), enc.encode(body)))) return false;
    const { login, expires } = JSON.parse(new TextDecoder().decode(unb64(body)));
    return expires > Date.now() && isAdmin(env, login);
  } catch {
    return false;
  }
}

export const isAdmin = (env, login) => typeof login === 'string' && login.toLowerCase() === env.ADMIN_GITHUB.trim().toLowerCase();

export const randomState = () => b64(crypto.getRandomValues(new Uint8Array(24)));

export async function githubLogin(env, code, redirectUri) {
  const token = await (await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID.trim(), client_secret: env.GITHUB_CLIENT_SECRET.trim(), code, redirect_uri: redirectUri })
  })).json();
  if (!token.access_token) return { error: token.error === 'incorrect_client_credentials' ? 'anahtar' : 'kod' };
  const user = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token.access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'smimega' }
  });
  return user.ok ? { login: (await user.json()).login } : { error: 'kod' };
}
