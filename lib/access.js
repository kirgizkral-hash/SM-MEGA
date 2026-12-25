// Cloudflare Access'in verdiği giriş belgesini sunucuda doğrular.
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const decode = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

export async function verifyAccess(request, env) {
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud, ADMIN_EMAIL: admin } = env;
  if (!team || !aud || !admin) return false; // ayar eksikse kapı kapalı
  try {
    const [head, payload, signature] = (request.headers.get('Cf-Access-Jwt-Assertion') || '').split('.');
    const header = decode(head);
    const claims = decode(payload);
    const issuer = `https://${team}`;
    if (header.alg !== 'RS256' || claims.iss !== issuer) return false;
    if (![].concat(claims.aud).includes(aud)) return false;
    if (!(claims.exp * 1000 > Date.now())) return false;
    if (String(claims.email).toLowerCase() !== admin.trim().toLowerCase()) return false;
    const { keys } = await (await fetch(`${issuer}/cdn-cgi/access/certs`)).json();
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    return await crypto.subtle.verify(algorithm, key, bytes(signature), new TextEncoder().encode(`${head}.${payload}`));
  } catch {
    return false;
  }
}
