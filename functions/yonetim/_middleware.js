import { configured, cookie, createSession, githubLogin, HOURS, isAdmin, randomState, setCookie, validSession } from '../../lib/auth.js';
import { SECURITY_HEADERS } from '../../lib/data.js';

function reply(body, status, headers = []) {
  const h = new Headers({ ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  headers.forEach(([k, v]) => h.append(k, v));
  return new Response(body, { status, headers: h });
}

// Buraya yalnızca bizim yazdığımız sabit yazılar girer.
const page = (message, button) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>smimega panel</title><link rel="stylesheet" href="/styles.css"></head><body><main><h1>PANEL</h1><p>${message}</p>${button ? '<a class="button" href="/yonetim/giris">GitHub ile giriş yap</a>' : ''}</main></body></html>`;

export async function onRequest({ request, env, next }) {
  if (!configured(env)) return reply(page('Bu sayfa kilitli. Kurulum henüz tamamlanmadı.'), 403);
  const url = new URL(request.url);
  const callback = url.origin + '/yonetim/donus';

  if (url.pathname === '/yonetim/giris') {
    const state = randomState();
    const target = new URL('https://github.com/login/oauth/authorize');
    target.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: callback, state, allow_signup: 'false' });
    return reply(null, 302, [['Location', target.href], ['Set-Cookie', setCookie('__Host-durum', state, 600)]]);
  }

  if (url.pathname === '/yonetim/donus') {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    // Girişi bu telefonun başlattığından emin ol.
    if (!code || !state || state !== cookie(request, '__Host-durum')) return reply(page('Giriş yarım kaldı, tekrar dene.', true), 403);
    const login = await githubLogin(env, code, callback).catch(() => null);
    if (!isAdmin(env, login)) return reply(page('Bu hesabın panele izni yok.', true), 403);
    return reply(null, 302, [
      ['Location', '/yonetim/'],
      ['Set-Cookie', setCookie('__Host-oturum', await createSession(env, login), HOURS * 3600)],
      ['Set-Cookie', setCookie('__Host-durum', '', 0)]
    ]);
  }

  if (!(await validSession(request, env))) return reply(page('Devam etmek için giriş yap.', true), 403);

  const original = await next();
  const response = new Response(original.body, original);
  Object.entries(SECURITY_HEADERS).forEach(([k, v]) => response.headers.set(k, v));
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
