'use strict';

// Yazılar sayfaya yalnızca textContent ile girer; içine gizlenen kod çalışmaz.
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function card(lines, hot) {
  const box = el('div', '', hot ? 'card hot' : 'card');
  lines.forEach(([text, className]) => box.append(el('p', text, className)));
  return box;
}

function fill(id, nodes, emptyText) {
  document.getElementById(id).replaceChildren(...(nodes.length ? nodes : [el('p', emptyText, 'muted')]));
}

const day = (iso) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) : '');
const when = (iso) => new Date(iso).toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function matchCard(m) {
  return card([[when(m.at), 'muted'], ['smimega – ' + m.opponent, 'big'], [m.score || m.game, m.score ? 'tag' : 'muted']]);
}

function countdownText(iso) {
  const minutes = Math.ceil((Date.parse(iso) - Date.now()) / 60000);
  if (minutes <= 0) return 'Maç saati geldi';
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const parts = [d && d + ' gün', h && h + ' saat', !d && (minutes % 60) && (minutes % 60) + ' dakika'].filter(Boolean);
  return 'Maça ' + parts.join(' ') + ' kaldı';
}

let nextAt = '';
function tick() {
  document.getElementById('countdown').textContent = nextAt ? countdownText(nextAt) : '';
}
setInterval(tick, 15000);

function render(data) {
  const matches = data.matches || [];
  // 6 saatten eski maç, skoru girilmese de bitmiş sayılır.
  const open = (m) => !m.score && Date.parse(m.at) > Date.now() - 6 * 3600000;
  const upcoming = matches.filter(open);
  const news = data.announcements || [];
  const next = upcoming[0];
  nextAt = next ? next.at : '';
  tick();

  fill('next', next ? [el('p', 'smimega – ' + next.opponent, 'big'), el('p', [when(next.at), next.game].filter(Boolean).join(' · '), 'muted')] : [], 'Henüz maç girilmedi.');
  document.getElementById('latest').textContent = news[0] ? news[0].title : 'Henüz duyuru yok.';
  fill('upcoming', upcoming.map(matchCard), 'Yaklaşan maç yok.');
  fill('past', matches.filter((m) => !open(m)).map(matchCard), 'Biten maç yok.');
  fill('announcements', news.map((n) => card([[day(n.at), 'muted'], [n.title, 'big'], [n.text, '']])), 'Henüz duyuru yok.');
  fill('roster', (data.roster || []).map((p) => card([[p.nick, 'big'], [p.role, 'muted']])), 'Kadro henüz girilmedi.');

  const names = { kick: 'Kick', youtube: 'YouTube', discord: 'Discord' };
  document.getElementById('links').replaceChildren(...Object.entries(names)
    .filter(([key]) => String((data.links || {})[key]).startsWith('https://'))
    .map(([key, label]) => {
      const a = el('a', label, 'ghost');
      Object.assign(a, { href: data.links[key], target: '_blank', rel: 'noopener noreferrer' });
      return a;
    }));

  const url = data.live && data.live.url;
  const link = document.getElementById('live-link');
  link.hidden = !String(url).startsWith('https://');
  if (!link.hidden) link.href = url;
  document.getElementById('live').hidden = !(data.live && data.live.on);
}

function show() {
  const id = ['matches', 'news', 'team'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== id; });
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.hash === '#' + id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', show);
show();

function refresh() {
  return fetch('/api/data', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(render)
    .catch(() => {
      document.getElementById('latest').textContent = 'Bilgiler alınamadı. İnternetini kontrol et.';
    });
}
refresh();
// Uygulamaya geri dönünce bilgiler yenilenir.
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

const notifyButton = document.getElementById('notify');
const notifyHelp = (message) => { document.getElementById('notify-help').textContent = message; };
const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function subscribe() {
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const { key } = await (await fetch('/api/abone', { cache: 'no-store' })).json();
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  }
  const response = await fetch('/api/abone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: subscription.endpoint }) });
  if (!response.ok) throw new Error(response.status);
  notifyButton.textContent = 'Bildirimler açık ✓';
  notifyButton.disabled = true;
  notifyHelp('');
}

notifyButton.addEventListener('click', async () => {
  if (!supported) {
    notifyHelp('iPhone\'da önce uygulamayı ana ekrana ekle, sonra oradaki simgeden açıp tekrar dene.');
    return;
  }
  try {
    if (await Notification.requestPermission() !== 'granted') {
      notifyHelp('Bildirim izni kapalı. Telefon ayarlarından smimega için izin ver.');
      return;
    }
    await subscribe();
  } catch {
    notifyHelp('Bildirim açılamadı. İnternetini kontrol edip tekrar dene.');
  }
});

if (supported && Notification.permission === 'granted') subscribe().catch(() => {});
