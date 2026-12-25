# smimega

Takım uygulaması. Telefona "Ana ekrana ekle" ile kurulur.

- `public/` telefonda görünen dosyalar (`public/yonetim/` panel)
- `functions/` sunucu kısmı, `lib/` ortak kod
- `node tests/test.mjs` kilidi ve kaydetmeyi dener

## Cloudflare ayarları
- D1 veritabanı bağlantısı: `DB`
- Değişkenler: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ADMIN_EMAIL`

Ayarlar eksikse panel kapalı kalır.

## Durum
1. Görünen kısım: hazır
2. Yönetici paneli: kod hazır, Cloudflare ayarı bekliyor
3. Bildirim: yapılacak
