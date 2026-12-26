// Telefon bildirimi. İçerik gönderilmez, telefon sabit "Yayın açıldı" yazısını gösterir.
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ALG = { name: 'ECDSA', namedCurve: 'P-256' };

// Cloudflare ücretsiz paketi tek seferde sınırlı sayıda dış istek yapar.
export const MAX_PHONES = 45;

// Sunucu yalnızca bilinen bildirim hizmetlerine istek atar.
export function allowedEndpoint(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.port || u.username || u.password || value.length > 800) return false;
    return u.hostname === 'fcm.googleapis.com' || u.hostname === 'updates.push.services.mozilla.com' ||
      u.hostname.endsWith('.push.apple.com') || u.hostname.endsWith('.notify.windows.com');
  } catch {
    return false;
  }
}

async function tables(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS phones (endpoint TEXT PRIMARY KEY)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS keys (id INTEGER PRIMARY KEY, body TEXT NOT NULL)').run();
}

// Bildirim anahtarı ilk kullanımda üretilir ve veritabanında kalır.
export async function keys(db) {
  await tables(db);
  let row = await db.prepare('SELECT body FROM keys WHERE id = 1').first();
  if (!row) {
    const pair = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
    const body = JSON.stringify({
      publicKey: b64(await crypto.subtle.exportKey('raw', pair.publicKey)),
      privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey)
    });
    await db.prepare('INSERT OR IGNORE INTO keys (id, body) VALUES (1, ?)').bind(body).run();
    row = await db.prepare('SELECT body FROM keys WHERE id = 1').first();
  }
  return JSON.parse(row.body);
}

export async function addPhone(db, endpoint) {
  await tables(db);
  const known = await db.prepare('SELECT endpoint FROM phones WHERE endpoint = ?').bind(endpoint).first();
  if (known) return true;
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM phones').first();
  if (n >= MAX_PHONES) return false;
  await db.prepare('INSERT OR IGNORE INTO phones (endpoint) VALUES (?)').bind(endpoint).run();
  return true;
}

// Liste sahte kayıtlarla dolarsa boşaltılır; gerçek telefonlar uygulamayı açınca geri yazılır.
export async function clearPhones(db) {
  await tables(db);
  await db.prepare('DELETE FROM phones').run();
}

export async function notifyAll(db, subject) {
  const { publicKey, privateKey } = await keys(db);
  const key = await crypto.subtle.importKey('jwk', privateKey, ALG, false, ['sign']);
  const { results } = await db.prepare('SELECT endpoint FROM phones LIMIT ?').bind(MAX_PHONES).all();
  const sent = await Promise.all(results.map(async ({ endpoint }) => {
    try {
      const part = (o) => b64(enc.encode(JSON.stringify(o)));
      const unsigned = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: subject });
      const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned));
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `vapid t=${unsigned}.${b64(signature)}, k=${publicKey}`, TTL: '3600', Urgency: 'high' }
      });
      // Silinmiş uygulamaların adreslerini temizle.
      if (response.status === 404 || response.status === 410) await db.prepare('DELETE FROM phones WHERE endpoint = ?').bind(endpoint).run();
      return response.ok;
    } catch {
      return false;
    }
  }));
  return { sent: sent.filter(Boolean).length, total: results.length };
}
