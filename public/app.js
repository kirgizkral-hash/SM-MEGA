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

function matchCard(m) {
  return card([[m.when, 'muted'], ['smimega – ' + m.opponent, 'big'], [m.score || m.game, m.score ? 'tag' : 'muted']]);
}

function render(data) {
  const matches = data.matches || [];
  const upcoming = matches.filter((m) => !m.score);
  const news = data.announcements || [];
  const next = upcoming[0];

  fill('next', next ? [el('p', 'smimega – ' + next.opponent, 'big'), el('p', next.when + ' · ' + next.game, 'muted')] : [], 'Henüz maç girilmedi.');
  document.getElementById('latest').textContent = news[0] ? news[0].title : 'Henüz duyuru yok.';
  fill('upcoming', upcoming.map(matchCard), 'Yaklaşan maç yok.');
  fill('past', matches.filter((m) => m.score).map(matchCard), 'Biten maç yok.');
  fill('announcements', news.map((n) => card([[n.date, 'muted'], [n.title, 'big'], [n.text, '']])), 'Henüz duyuru yok.');

  const url = data.live && data.live.url;
  if (data.live && data.live.on && typeof url === 'string' && url.startsWith('https://')) {
    document.getElementById('live-link').href = url;
    document.getElementById('live').hidden = false;
  }
}

function show() {
  const id = ['matches', 'news'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== id; });
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.hash === '#' + id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', show);
show();

fetch('data.json', { cache: 'no-store' })
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(render)
  .catch(() => {
    document.getElementById('latest').textContent = 'Bilgiler alınamadı. İnternetini kontrol et.';
  });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
