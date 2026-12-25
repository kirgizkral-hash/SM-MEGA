# smimega

Takım uygulaması. Telefona "Ana ekrana ekle" ile kurulur.

- `public/` telefonda görünen dosyalar (`public/yonetim/` panel)
- `functions/` sunucu kısmı, `lib/` ortak kod
- `node tests/test.mjs` kilidi ve kaydetmeyi dener

## Cloudflare ayarları
- D1 veritabanı bağlantısı: `DB`
- Değişkenler: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ADMIN_GITHUB`, `SESSION_SECRET` (en az 32 karakter)
- GitHub OAuth App dönüş adresi: `https://sm-mega.pages.dev/yonetim/donus`

Ayarlar eksikse panel kapalı kalır.

## Durum
1. Görünen kısım: hazır
2. Yönetici paneli: kod hazır, Cloudflare ayarı bekliyor
3. Bildirim: yapılacak
