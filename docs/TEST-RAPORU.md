# Test raporu

28 Aralık 2026. Tüm testler kurgu veriyle, yerel makinede çalıştı (4 çekirdek, Node.js 22, PostgreSQL). Canlı sunucu ölçümü değildir.

## Otomatik testler

| Grup | Sonuç | Yeniden çalıştırma |
|---|---|---|
| Birim ve entegrasyon, PGlite | 20 dosya, 86 test geçti | `npm test` |
| Aynı testler, PostgreSQL 16 | 86 test geçti, eş zamanlı işlemler ayrı bağlantılarla yarıştı | `TEST_DATABASE_URL=... npm test` |
| Tarayıcı: form, oyun yükleme, jüri, güvenlik başlıkları | 4 test geçti | `npm run test:e2e -- organizer-tools` |
| Tarayıcı: giriş, aday süzgeci, navbar | 7 test geçti | `npm run test:e2e -- navbar candidate-filters auth-hydration` |
| Tarayıcı: sekiz rolün bütün bağlantıları | Kırık bağlantı, sunucu hatası ve boş sayfa bulunmadı | `npm run test:e2e -- smoke-crawl` |
| Tür ve kod denetimi, derleme | Hatasız | `npm run typecheck`, `npm run lint`, `npm run build` |
| Bağımlılık taraması | Bilinen açık yok | `npm audit --omit=dev` |

24 kabul senaryosu `tests/acceptance.test.ts` dosyasındadır. Liste [gereksinim durumunda](GEREKSINIM-DURUMU.md#kritik-kabul-senaryoları).

## Güvenlik testleri

| Konu | Sınanan |
|---|---|
| Yetki | Başka adayın transkripti, başka etkinlik, başka eğitmenin ücreti, başka jürinin puanı, ayrılan takım üyesi |
| Kimlik | Bağlantının tekrar kullanımı, giriş hız sınırı, hesabı ele vermeyen sıfırlama yanıtı |
| Dosya | Yanlış tür, sahte uzantı, ZIP yol kaçışı, ZIP bombası, kota aşımında geri alma |
| Tarayıcı | CSP nonce'u, yabancı origin'den istek (403), oyunun çerez, yerel depo ve ağa erişememesi |
| Kişisel veri | Saklama süresi, veri dökümü, arşive katılımcı adı ve kapalı medya girmemesi |

## Eş zamanlılık

Son kontenjan, QR yoklaması, halk oyu, bağlantı kullanımı, stok ve salon ayırma işlemleri `Promise.allSettled` ile aynı anda başlatılır ve veritabanındaki son durum sayılır.

## Performans

Üretim derlemesi, sayfa başına 150 istek, 10 eş zamanlı bağlantı, 70 kurgu başvuru. `npm run measure` ile alındı. Hatalı yanıt yoktur.

| Sayfa | Ortanca (ms) | %95 (ms) | En yavaş (ms) | İstek/sn |
|---|---|---|---|---|
| Ana sayfa | 90 | 193 | 197 | 101 |
| Etkinlik | 102 | 129 | 180 | 95 |
| Arşiv | 66 | 77 | 79 | 149 |
| Başvuru formu | 123 | 197 | 237 | 77 |
| Aday sıralaması | 234 | 266 | 274 | 42 |
| Başvurular | 633 | 776 | 975 | 16 |
| İstatistikler | 106 | 126 | 143 | 95 |
| Denetim | 81 | 102 | 106 | 123 |

En yavaş sayfa başvuru listesidir, çünkü her adayın inceleme formunu birlikte çizer.

Lighthouse, mobil profil:

| Sayfa | Performans | Erişilebilirlik | En iyi uygulamalar |
|---|---|---|---|
| Ana sayfa | 99 | 100 | 100 |
| Başvuru | 92 | 100 | 100 |
| Etkinlik | 99 | 100 | 100 |

## Erişilebilirlik ve düzen

axe ile WCAG A ve AA kuralları 60 sayfa ve tema birleşiminde tarandı, ihlal bulunmadı. 37 sayfa hem 1280 piksel koyu hem 390 piksel açık temada açıldı. Konsol hatası ve yatay taşma görülmedi. Otomatik tarama ekran okuyucu denemesinin yerini tutmaz.

## Yedek

`scripts/backup.sh` yedeği geçici bir veritabanına geri yükledi ve 106 tablonun satır sayısını karşılaştırdı. Fark yoktu, süre 1,4 saniyeydi.

## Denenmeyenler

Canlı sunucu, gerçek e-posta teslimi, S3, ClamAV ve gerçek OpenAI yanıtları. Yük testi yalnızca yerel makinede yapıldı.
