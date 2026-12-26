import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECURITY_HEADERS } from '../lib/data.js';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet as subscribeGet, onRequestPost as subscribePost } from '../functions/api/abone.js';
import { createSession } from '../lib/auth.js';
import { onRequest } from '../functions/yonetim/_middleware.js';
import { onRequestDelete, onRequestGet, onRequestPut } from '../functions/yonetim/kaydet.js';
import { onRequestGet as publicData } from '../functions/api/data.js';

const sqlite = new DatabaseSync(':memory:');
const DB = { prepare(sql) {
  let args = [];
  const s = { bind: (...a) => { args = a; return s; },
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }) };
  return s;
} };
const env = { DB, GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'gizli', ADMIN_GITHUB: 'sahip', SESSION_SECRET: 'x'.repeat(40) };
let githubUser = 'sahip';
globalThis.fetch = async (url) => Response.json(String(url).includes('access_token') ? { access_token: 't' } : { login: githubUser });

const call = (path, cookies = '', e = env) => onRequest({ request: new Request('https://x' + path, { headers: { Cookie: cookies } }), env: e, next: async () => new Response('panel') });
const status = async (...a) => (await call(...a)).status;

const session = '__Host-oturum=' + await createSession(env, 'sahip');
assert.equal(await status('/yonetim/', session), 200, 'doğru oturum');
assert.equal(await status('/yonetim/'), 403, 'oturum yok');
assert.equal(await status('/yonetim/kaydet', session + 'x'), 403, 'bozuk imza');
assert.equal(await status('/yonetim/', '__Host-oturum=' + await createSession(env, 'sahip', 1)), 403, 'süresi dolmuş');
assert.equal(await status('/yonetim/', '__Host-oturum=' + await createSession(env, 'kotu')), 403, 'başka kişi');
assert.equal(await status('/yonetim/', '__Host-oturum=' + await createSession({ SESSION_SECRET: 'y'.repeat(40) }, 'sahip')), 403, 'sahte anahtar');
assert.equal(await status('/yonetim/', session, { DB }), 403, 'ayar yoksa kapalı');

const start = await call('/yonetim/giris');
const state = new URL(start.headers.get('Location')).searchParams.get('state');
assert.ok(state && start.headers.get('Set-Cookie').includes('HttpOnly'));
assert.equal(await status('/yonetim/donus?code=c&state=yanlis', '__Host-durum=' + state), 403, 'yanlış durum');
assert.equal(await status('/yonetim/donus?code=c&state=' + state), 403, 'çerez yok');
assert.equal(await status('/yonetim/donus?code=c&state=' + state, '__Host-durum=' + state), 302);
githubUser = 'yabanci';
assert.equal(await status('/yonetim/donus?code=c&state=' + state, '__Host-durum=' + state), 403, 'yabancı hesap');

const put = (body, origin = 'https://x') => onRequestPut({ env, request: new Request('https://x/yonetim/kaydet',
  { method: 'PUT', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
assert.deepEqual((await (await publicData({ env })).json()).matches, [], 'boş başlar');
const data = { matches: [{ opponent: 'R', at: '2027-01-01T18:00:00Z' }, { opponent: '' }], links: { kick: 'javascript:alert(1)' }, gizli: 1 };
assert.equal((await put({ version: 0, data }, 'https://kotu.com')).status, 403, 'başka siteden');
assert.equal((await put({ version: 0, data })).status, 200);
assert.equal((await put({ version: 0, data })).status, 409, 'eski sürüm ezmez');
assert.equal((await put({ version: 1, data })).status, 200);
const saved = await (await onRequestGet({ env })).json();
assert.equal(saved.version, 2);
assert.equal(saved.data.matches.length, 1);
assert.equal(saved.data.links.kick, '');
assert.equal(saved.data.gizli, undefined);
globalThis.fetch = async () => Response.json({ error: 'incorrect_client_credentials' });
const bad = await call('/yonetim/donus?code=c&state=' + state, '__Host-durum=' + state);
assert.equal(bad.status, 403);
assert.ok((await bad.text()).includes('gizli anahtarı kabul etmedi'));
// Bildirim
const sub = (endpoint, origin = 'https://x') => subscribePost({ env, request: new Request('https://x/api/abone',
  { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ endpoint }) }) });
assert.equal((await sub('https://kotu.com/a')).status, 400, 'bilinmeyen adres');
assert.equal((await sub('https://fcm.googleapis.com/a', 'https://kotu.com')).status, 403);
assert.equal((await sub('https://fcm.googleapis.com/a')).status, 200);
assert.equal((await sub('https://web.push.apple.com/b')).status, 200);
const publicKey = (await (await subscribeGet({ env })).json()).key;
const calls = [];
globalThis.fetch = async (url, options) => { calls.push([url, options]); return new Response(null, { status: url.includes('apple') ? 410 : 201 }); };
const now = await (await onRequestGet({ env })).json();
const live = await (await put({ version: now.version, data: { live: { on: true } } })).json();
assert.deepEqual(live.notified, { sent: 1, total: 2 });
const [, token, k] = calls[0][1].headers.Authorization.match(/t=(.+), k=(.+)/);
assert.equal(k, publicKey);
const [h, c, sig] = token.split('.');
const vk = await crypto.subtle.importKey('raw', Buffer.from(publicKey, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, vk, Buffer.from(sig, 'base64url'), Buffer.from(h + '.' + c)), 'imza');
assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM phones').get().n, 1, 'silinen telefon temizlenir');
const again = await (await put({ version: now.version + 1, data: { live: { on: true } } })).json();
assert.equal(again.notified, undefined, 'açıkken tekrar gitmez');

// Çıkış
const out = await call('/yonetim/cikis', session);
assert.ok(out.headers.get('Set-Cookie')?.includes('__Host-oturum=; Path=/; Max-Age=0'), 'çıkış çerezi siler');

// Bildirim listesini sıfırlama
const wipe = (origin) => onRequestDelete({ env, request: new Request('https://x/yonetim/kaydet', { method: 'DELETE', headers: { Origin: origin } }) });
const count = () => sqlite.prepare('SELECT COUNT(*) n FROM phones').get().n;
assert.equal((await wipe('https://kotu.com')).status, 403);
assert.equal(count(), 1, 'başka site silemez');
assert.equal((await wipe('https://x')).status, 200);
assert.equal(count(), 0);
assert.equal((await sub('https://a:b@fcm.googleapis.com/a')).status, 400, 'kullanıcılı adres');

// Güvenlik başlıkları iki yerde aynı olmalı
const fileHeaders = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.ok(fileHeaders.includes(`${k}: ${v}`), k);
assert.ok(SECURITY_HEADERS['Permissions-Policy'] && SECURITY_HEADERS['Cross-Origin-Opener-Policy']);

console.log('Tüm kontroller geçti');
