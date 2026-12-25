import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/yonetim/_middleware.js';
import { onRequestGet, onRequestPut } from '../functions/yonetim/kaydet.js';
import { onRequestGet as publicData } from '../functions/api/data.js';

const sqlite = new DatabaseSync(':memory:');
const DB = { prepare(sql) {
  let args = [];
  const s = { bind: (...a) => { args = a; return s; },
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }) };
  return s;
} };
const env = { DB, ACCESS_TEAM_DOMAIN: 't.cloudflareaccess.com', ACCESS_AUD: 'aud1', ADMIN_EMAIL: 'a@b.co' };

const alg = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const pair = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
globalThis.fetch = async () => Response.json({ keys: [jwk] });
const b64 = (v) => Buffer.from(v).toString('base64url');
async function token(over = {}, key = pair.privateKey) {
  const body = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' +
    b64(JSON.stringify({ iss: 'https://t.cloudflareaccess.com', aud: ['aud1'], email: 'a@b.co', exp: Date.now() / 1000 + 60, ...over }));
  return body + '.' + b64(Buffer.from(await crypto.subtle.sign(alg, key, Buffer.from(body))));
}
const gate = async (jwt, e = env) => (await onRequest({
  request: new Request('https://x/yonetim/', { headers: jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {} }),
  env: e, next: async () => new Response('panel') })).status;

const other = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
assert.equal(await gate(await token()), 200, 'doğru giriş');
assert.equal(await gate(null), 403, 'belge yok');
assert.equal(await gate('a.b.c'), 403, 'saçma belge');
assert.equal(await gate(await token({}, other.privateKey)), 403, 'sahte imza');
assert.equal(await gate(await token({ exp: 1 })), 403, 'süresi dolmuş');
assert.equal(await gate(await token({ email: 'kotu@b.co' })), 403, 'başka kişi');
assert.equal(await gate(await token({ aud: ['x'] })), 403, 'başka uygulama');
assert.equal(await gate(await token(), { DB }), 403, 'ayar yoksa kapalı');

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
console.log('Tüm kontroller geçti');
