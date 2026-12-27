# Sunum ve demo

[Transkript doğrulama, test sonuçları ve canlı değişiklik çalışması](TRANSKRIPT.md)

## Sunum sırası

1. Ana sayfadan Başvuru bağlantısını aç. Değerlendirme kutusunda etkinliğin ölçütlerini ve varsa bonusları incele.
2. Yalnızca demo ortamında, bir takma ad gir ve doğrulama kodunu göster. Ekrandaki kodu ikinci adıma yaz. Boş alanları kurgu verilerle doldur. Kimlik bilgileri kaldırılmış, GANO satırı metin olarak okunabilen bir PDF yükle. GANO ortak panelde görünür, PDF saklanmaz.
3. Giriş ekranından Hoca girişi bağlantısına git veya `/hoca` adresini aç. Değerlendirme panelini açıp etkinlikte Başvuruları incele seçeneğine tıkla. Gerçek ortamda ilgili etkinlik için organizatör rolü gerekir. Başvuruyu incele, öğrencilik kanıtını ve puan gerekçelerini kontrol et. Sıralama ön izlemesinde kategori kontenjanlarını karşılaştır. Kesinleştirme ortak veriyi değiştirir.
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

## Başvuru incelemesi

Üretimde tek kullanımlık kod üniversite e-postasına gönderilir ve 15 dakika geçerlidir. Demo yalnızca sentetik adresleri kabul eder. Bu kod, adres kontrolü içindir. Öğrencilik kanıtı için organizatörün güncel transkripti ayrıca incelemesi gerekir.

Form gönderiminden sonra yerel sınıflandırıcı motivasyon, deneyim ve araç yanıtlarını inceler. Türkçe kurgu cümleler üzerinde karakter üçlülerinin kosinüs benzerliğiyle en yakın örneği bulur. Belirsiz eşleşmelerde çıkarım yapmaz. Metinleri doğrulamak için kaynak yanıtları açın. Yanlış ve eksik eşleşmeler mümkündür. Modelin başarımı gerçek öğrenci verileriyle ölçülmedi. Belge gerçekliğini veya öğrenci statüsünü doğrulamaz. İsteğe bağlı `LOCAL_REVIEW_AI=true` seçeneği aynı makinedeki Ollama modelini alıntı çıkarmak için kullanır. Bu seçenek kapalıyken harici model gerekmez.

Ön inceleme sırası sayfadaki sınıflandırılamayan yanıt sayısına göre belirlenir. Resmî liste tüm kategorileri kapsar. Organizatörlerin ağırlıklı puanlarının ortalamasına etkinlikte tanımlı bonuslar eklenir. Demo ölçütleri motivasyon %40, deneyim ve portfolyo %35, teknik hazırlık %25 şeklindedir. İkinci ve üçüncü sınıfa 5, önceki ret kaydına 3 puan eklenir. Geçerli doğrulaması veya puanı olmayan adaylar kesinleştirmeyi durdurur. Kontenjanın dışındaki uygun adaylar yedek olur. Davet süresi ve yedek çağrısı için e-posta işçisi çalışmalıdır.

## Tarayıcı testi

Yerel web ve oyun sunucuları açıkken `LOCAL_DEMO_TEST=true npm run test:e2e -- tests/e2e/teacher.spec.ts --workers=1` ile iki oyun ve başvuru akışı sınanır. Bu komut yerel demo veritabanına bir kurgu başvuru ekler. Seçimi kesinleştirmez.
