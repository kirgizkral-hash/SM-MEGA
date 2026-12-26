import { json } from '../../lib/data.js';
import { addPhone, allowedEndpoint, keys } from '../../lib/push.js';

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: 'kapalı' }, 503);
  return json({ key: (await keys(env.DB)).publicKey });
}

export async function onRequestPost({ request, env }) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'kaynak' }, 403);
  if (!env.DB) return json({ error: 'kapalı' }, 503);
  const raw = await request.text();
  let endpoint;
  try { endpoint = JSON.parse(raw.slice(0, 2000)).endpoint; } catch { return json({ error: 'bozuk veri' }, 400); }
  if (typeof endpoint !== 'string' || !allowedEndpoint(endpoint)) return json({ error: 'adres' }, 400);
  if (!(await addPhone(env.DB, endpoint))) return json({ error: 'dolu' }, 409);
  return json({ ok: true });
}
