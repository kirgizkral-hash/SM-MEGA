import { clean, load, json } from '../../lib/data.js';
import { clearPhones, notifyAll } from '../../lib/push.js';

// Buraya gelen her istek önce _middleware.js'teki kilitten geçer.
export async function onRequestGet({ env }) {
  return json(await load(env.DB));
}

export async function onRequestDelete({ request, env }) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'kaynak' }, 403);
  if (!env.DB) return json({ error: 'veritabanı bağlı değil' }, 503);
  await clearPhones(env.DB);
  return json({ ok: true });
}

export async function onRequestPut({ request, env }) {
  // Başka bir siteden gizlice gönderilen istekleri reddet.
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'kaynak' }, 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'tür' }, 415);
  if (!env.DB) return json({ error: 'veritabanı bağlı değil' }, 503);

  const raw = await request.text();
  if (raw.length > 300000) return json({ error: 'çok büyük' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: 'bozuk veri' }, 400); }
  if (!Number.isInteger(body?.version) || !body.data) return json({ error: 'eksik veri' }, 400);

  const data = clean(body.data);
  const before = (await load(env.DB)).data;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS store (id INTEGER PRIMARY KEY, version INTEGER NOT NULL, body TEXT NOT NULL)').run();
  const result = body.version === 0
    ? await env.DB.prepare('INSERT OR IGNORE INTO store (id, version, body) VALUES (1, 1, ?)').bind(JSON.stringify(data)).run()
    : await env.DB.prepare('UPDATE store SET version = version + 1, body = ? WHERE id = 1 AND version = ?').bind(JSON.stringify(data), body.version).run();
  if (!result.meta.changes) return json({ error: 'eski sürüm' }, 409);
  // Bildirim yalnızca yayın kapalıyken açıldığında gider.
  let notified;
  if (data.live.on && !before.live?.on) {
    notified = await notifyAll(env.DB, new URL(request.url).origin).catch(() => ({ sent: 0, total: -1 }));
  }
  return json({ version: body.version + 1, data, notified });
}
