# Sunum ve demo

## Sunum sırası

1. Ana sayfadan Başvuru bağlantısını aç. Değerlendirme kutusunda etkinliğin ölçütlerini ve varsa bonusları incele.
2. Yalnızca demo ortamında, hazır örnek adresle kod iste. Ekrandaki kodu girip başvuruyu gönder. Örnek transkript sunucuda oluşturulur.
3. Giriş ekranındaki demo bölümünden organizatörü seç. Başvuruyu incele, öğrencilik kanıtını ve puan gerekçelerini kontrol et. Sıralama ön izlemesinde kategori kontenjanlarını karşılaştır. Kesinleştirme ortak veriyi değiştirir.
4. Panelde istatistikleri filtrele, CSV indir veya yazdırma ekranından PDF kaydet. Diğer rolleri incelemek için çıkış yapıp giriş sayfasına dön.
5. Arşivdeki oyunları ayrı oyun adresinden aç.

## Ayrı demo kurulumu

[Render kurulumunu başlat](https://render.com/deploy?repo=https://github.com/berfinhazar/baun-gamejam-platform). Bu bağlantı kurulum ekranını açar. Yayın sonrası paylaşılacak adres web servisinin HTTPS adresidir.

- `render.yaml` web, statik oyun sitesi ve PostgreSQL tanımlar. Oluşan oyun adresi farklıysa web servisinde `GAMES_ORIGIN` değerini güncelle ve yeniden dağıt.
- `scripts/start-demo.mjs` her açılışta migrasyonları ve sentetik verileri uygular. Veritabanının adı `gamejam_demo` olmalıdır. `/api/health` veritabanına erişebildiğinde 200 döner.
- Yerel demo için ayrı bir boş `gamejam_demo` veritabanı oluştur. `DATABASE_URL` bu veritabanına yönelmelidir. `APP_ENV=test`, `DEMO_ACCESS=true`, rastgele bir `DEMO_PASSWORD` (12–128 karakter), `BETTER_AUTH_SECRET` ve `APP_DATA_KEY` tanımla. README’deki migrasyon, seed ve yerel sunucu komutlarını çalıştır.
- Ortak roller yönetici erişimi içerir. Gerçek kişisel veri, üretim anahtarları veya gerçek e-posta hizmeti kullanma. Sunumdan sonra demoyu kapat. Üretimde ayrı bir veritabanı ve `APP_ENV=production` kullan.

## Kontrol kapsamı

`npm run typecheck`, `npm run lint`, `npm test` ve `npm run build` ile kaynakları denetle. Çalışan test sunucusunda `E2E_BASE_URL=http://127.0.0.1:3318 node --env-file=.env node_modules/@playwright/test/cli.js test --workers=2 --timeout=300000` ile tarayıcı kontrollerini çalıştır.

Rol taraması bağlantıları ve görünür kontrolleri inceler. Veri değiştiren her işlemi çalıştırmaz. Demo başvurusu ayrıca tarayıcıdan gönderildi ve organizatör panelinde görüldü. GitHub profil bilgisi, asil ve yedek listesinin kesinleştirilmesi, kontenjan açıldığında davet, sosyal duvar, yaratıcı girdiler, moderasyon ve istatistikler önceki denetimden sonra eklendi. Gerçek e-posta teslimi, dosya taraması ve canlı yayın ayrıca doğrulanmalıdır.
