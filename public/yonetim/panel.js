'use strict';
let version = 0;
let data = null;
const $ = (id) => document.getElementById(id);
const say = (message) => { $('status').textContent = message; };
const when = (iso) => new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

async function request(options) {
  const response = await fetch('/yonetim/kaydet', { cache: 'no-store', redirect: 'manual', ...options });
  if (!response.ok) throw Object.assign(new Error('istek'), { status: response.status });
  return response.json();
}

async function load() {
  ({ version, data } = await request());
  draw();
  $('panel').disabled = false;
}

async function save(change) {
  const next = structuredClone(data);
  change(next);
  $('panel').disabled = true;
  say('Kaydediliyor...');
  try {
    let notified;
    ({ version, data, notified } = await request({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, data: next }) }));
    draw();
    if (!notified) say('Kaydedildi.');
    else if (notified.total < 0) say('Kaydedildi ama bildirim gönderilemedi.');
    else say(`Kaydedildi. Bildirim: ${notified.total} telefondan ${notified.sent} tanesine gitti.`);
    return true;
  } catch (error) {
    if (error.status === 409) {
      await load();
      say('Başka bir yerden değişmiş. Güncel hali açıldı, tekrar dene.');
    } else {
      say(error.status === 503 ? 'Veritabanı henüz bağlanmamış.' : 'Kaydedilemedi. Sayfayı yenileyip tekrar giriş yap.');
    }
    return false;
  } finally {
    $('panel').disabled = false;
  }
}

function button(label, onClick) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.className = 'small';
  node.addEventListener('click', onClick);
  return node;
}

function rows(key, label, extra) {
  $(key).replaceChildren(...data[key].map((item, index) => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = label(item);
    row.append(name, ...(extra ? [extra(index)] : []), button('Sil', () => {
      if (confirm('Silinsin mi?')) save((d) => d[key].splice(index, 1));
    }));
    return row;
  }));
}

function draw() {
  $('live-button').textContent = data.live.on ? 'YAYINI BİTİR' : 'YAYINDAYIZ';
  $('live-form').elements.url.value = data.live.url;
  ['kick', 'youtube', 'discord'].forEach((k) => { $('links-form').elements[k].value = data.links[k]; });
  rows('matches', (m) => `${m.opponent} · ${when(m.at)}${m.score ? ' · ' + m.score : ''}`, (i) => button('Skor', () => {
    const score = prompt('Skor (boş bırakırsan silinir)', data.matches[i].score);
    if (score !== null) save((d) => { d.matches[i].score = score; });
  }));
  rows('announcements', (n) => n.title);
  rows('roster', (p) => (p.role ? `${p.nick} · ${p.role}` : p.nick));
}

function onSubmit(id, change) {
  $(id).addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const values = Object.fromEntries(new FormData(form));
    if (await save((d) => change(d, values)) && !['live-form', 'links-form'].includes(id)) form.reset();
  });
}

onSubmit('live-form', (d, v) => { d.live.url = v.url; });
onSubmit('match-form', (d, v) => {
  d.matches.push({ ...v, at: new Date(v.at).toISOString() });
  d.matches.sort((a, b) => a.at.localeCompare(b.at));
});
onSubmit('news-form', (d, v) => { d.announcements.unshift({ ...v, at: new Date().toISOString() }); });
onSubmit('roster-form', (d, v) => { d.roster.push(v); });
onSubmit('links-form', (d, v) => { d.links = v; });

$('live-button').addEventListener('click', () => {
  const on = !data.live.on;
  if (confirm(on ? 'Herkese CANLI gösterilsin mi?' : 'Yayın bitti olarak işaretlensin mi?')) save((d) => { d.live.on = on; });
});

$('reset-phones').addEventListener('click', async () => {
  if (!confirm('Liste silinsin mi? Uygulamayı tekrar açmayan telefona bildirim gitmez.')) return;
  try {
    await request({ method: 'DELETE' });
    say('Bildirim listesi sıfırlandı.');
  } catch {
    say('Sıfırlanamadı. Sayfayı yenileyip tekrar giriş yap.');
  }
});

load().then(() => say('')).catch(() => say('Açılamadı. Giriş yapılmamış ya da kurulum eksik olabilir.'));
