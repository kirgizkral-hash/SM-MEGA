// Veriyi okuma, temizleme ve ortak cevap başlıkları.
export const EMPTY = { live: { on: false, url: '' }, matches: [], announcements: [], roster: [], links: { kick: '', youtube: '', discord: '' } };

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v, max, clean) => (Array.isArray(v) ? v.slice(0, max).map((x) => clean(x || {})).filter(Boolean) : []);

export function httpsUrl(v) {
  const s = text(v, 300);
  try { return new URL(s).protocol === 'https:' ? s : ''; } catch { return ''; }
}

const date = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : '');

// Yalnızca bilinen alanları, sınırlı uzunlukta kabul eder.
export function clean(input) {
  const d = input || {};
  return {
    live: { on: d.live?.on === true, url: httpsUrl(d.live?.url) },
    matches: list(d.matches, 200, (m) => {
      const opponent = text(m.opponent, 60);
      const at = date(m.at);
      return opponent && at ? { opponent, at, game: text(m.game, 60), score: text(m.score, 20) } : null;
    }),
    announcements: list(d.announcements, 100, (n) => {
      const title = text(n.title, 100);
      return title ? { title, text: text(n.text, 1000), at: date(n.at) } : null;
    }),
    roster: list(d.roster, 40, (p) => {
      const nick = text(p.nick, 30);
      return nick ? { nick, role: text(p.role, 40) } : null;
    }),
    links: { kick: httpsUrl(d.links?.kick), youtube: httpsUrl(d.links?.youtube), discord: httpsUrl(d.links?.discord) }
  };
}

export async function load(db) {
  if (!db) return { version: 0, data: EMPTY };
  try {
    const row = await db.prepare('SELECT version, body FROM store WHERE id = 1').first();
    return row ? { version: row.version, data: JSON.parse(row.body) } : { version: 0, data: EMPTY };
  } catch (error) {
    if (String(error).includes('no such table')) return { version: 0, data: EMPTY };
    throw error;
  }
}

export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin'
};

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
