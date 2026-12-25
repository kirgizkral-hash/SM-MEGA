import { verifyAccess } from '../../lib/access.js';
import { SECURITY_HEADERS } from '../../lib/data.js';

export async function onRequest({ request, env, next }) {
  if (!(await verifyAccess(request, env))) {
    return new Response('Bu sayfa kilitli.', {
      status: 403,
      headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }
  const original = await next();
  const response = new Response(original.body, original);
  Object.entries(SECURITY_HEADERS).forEach(([k, v]) => response.headers.set(k, v));
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
