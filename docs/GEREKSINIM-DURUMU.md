# Yönerge gereksinim durumu

Son denetim 29 Aralık 2026. Tablo yönergedeki 27 maddeyi izler. **Var** maddenin alt başlıklarının uygulandığını, **Sınırlı** açıkta kalan bir parça olduğunu gösterir. Denenmeyenler [Bilinen sınırlar](#bilinen-sınırlar) bölümündedir.

| No | Durum | Kapsam | Nerede |
|---|---|---|---|
| 01 Kullanıcı ve roller | Var | Etkinlik bazlı çoklu rol, profil, parola sıfırlama, hesap kapatma | `modules/identity`, `/hesap`, `/panel/hesaplar` |
| 02 Etkinlik ve tema | Var | Taslak, ön izleme, yayın, kopyalama, arşiv, renk, görsel, yazı tipi, bölüm sırası | `modules/events`, etkinlik ayarları |
| 03 Başvuru | Var | Üniversite adresi kodu, dinamik alanlar, PDF denetimi, tekillik | `modules/admissions/form.ts`, `service.ts` |
| 04 Seçim | Var | Ölçüt, not, bonus, süzgeç, GitHub özeti, onaya bağlı yapay zekâ önerisi, sıralı liste | `modules/admissions`, `siralama` |
| 05 Kabul | Var | Kota kilidi, hesap, davet, süre, yedek çağrısı, e-posta yeniden denemesi | `review.ts`, `delivery/outbox.ts` |
| 06 Eğitim | Var | Plan, takvim, çoklu eğitmen, dosya ve bağlantı, soru, değerlendirme, değişiklik bildirimi | `modules/training`, `/panel/egitimler` |
| 07 Ücret | Var | Tarife, onaylı süre, sürümlü hakediş, ödeme, dışa aktarma | `modules/training`, `/panel/hakedis` |
| 08 Yoklama | Var | Elle ve süreli QR, mazeret, eşik, kişisel durum, uyarı, değişiklik geçmişi | `modules/training/attendance.ts`, `/yoklama` |
| 09 Yaratıcı girdi | Var | Ayarlanabilir kavram, renk ve cümle, takım kurulana kadar gizli | `community/creative.ts`, `/panel/yaratici` |
| 10 Takım | Var | Dağılım kuralı, rastgele dengeli atama, ön izleme, gerekçeli değişiklik, logo ve profil | `modules/teams`, `/panel/takim` |
| 11 Game Jam | Var | Zamanlı tema, geri sayım, süre uzatma, görev, günlük, destek talebi | `modules/jam` |
| 12 Oyun teslimi | Var | Sürümlü teslim, kapak ve görseller, ZIP denetimi, yayın onayı, yalıtılmış oynatma | `jam/submit.ts`, `package.ts`, `play.ts` |
| 13 Jüri | Sınırlı | Ölçüt, ağırlık, taslak, kesinleştirme, çoklu ödül, halk oyu. Eşitlikte sıra paylaşılır, başka eşitlik kuralı seçilemez | `jam/jury.ts` |
| 14 Duyuru | Var | Role göre ve zamanlı duyuru, bildirim, okunma, şablon, hatırlatma | `modules/notifications` |
| 15 Medya | Sınırlı | Duvar, albüm, etiket, beğeni, yorum, bildirim, moderasyon, canlı ekran. Video yeniden kodlanmaz | `community/wall.ts`, `/panel/duvar` |
| 16 Belge | Var | Rol ve ödül belgeleri, şablon, koşul, PDF, QR ile doğrulama, iptal | `modules/certificates` |
| 17 Bütçe ve kaynak | Var | Sponsor, bütçe, envanter, salon, ikram, görev, maliyet raporu | `modules/operations`, `kaynaklar` |
| 18 Arşiv | Sınırlı | Donmuş tema ve kayıt, oyun, ödül, ekip, takım, herkese açık medya, sayılar, yıl araması. Katılımcı adları gizlilik nedeniyle yayımlanmaz | `/arsiv`, `events/service.ts` |
| 19 İstatistik | Var | Grafik, süzgeç, yıl karşılaştırması, CSV, XLSX, PDF | `istatistik`, `/api/rapor` |
| 20 Yapılandırma | Var | Kurallar panelden değişir | [Mimari](MIMARI.md#koda-gömülmeyen-kurallar) |
| 21 Mimari ve veri | Var | Modüller, kısıtlar, kilitler, migrasyon, yedek doğrulaması | [Mimari](MIMARI.md), [ER](ER.md) |
| 22 Kimlik ve yetki | Var | Argon2id, sunucu oturumu, iptal, hız sınırı, kaynak sahipliği | [Yetki matrisi](YETKI-MATRISI.md) |
| 23 Web güvenliği | Var | CSP, origin denetimi, `zod`, denetim kaydı | [Tehdit analizi](TEHDIT-ANALIZI.md) |
| 24 Dosya ve kişisel veri | Var | İçerik denetimi, kota, özel erişim, saklama süresi, veri dökümü | `delivery`, `modules/privacy`, `/gizlilik` |
| 25 Arayüz ve performans | Sınırlı | Mobil uyum, açık ve koyu tema, WCAG taraması, ölçümler. Geçişlerde yükleniyor ekranı yalnızca başvuru sayfasındadır | [Test raporu](TEST-RAPORU.md) |
| 26 Kabul testleri | Var | 24 senaryonun tamamı | Aşağıda |
| 27 Teslim | Var | [Canlı HTTPS adresi](https://baungamejam.onrender.com), belgeler, CI, üç örnek etkinlik | [Canlı yayın](CANLI-YAYIN.md) |

## Kritik kabul senaryoları

Hepsi `tests/acceptance.test.ts` içindedir ve başlıkları aynı numarayı taşır.

| No | Beklenen davranış |
|---|---|
| 01–04 | Yinelenen başvuru engellenir, son kontenjana iki kabul kotayı aşmaz, önceki ret tanınır, e-posta hatasında kabul korunur |
| 05–09 | Geçici bağlantı bir kez kullanılır, başkasının transkripti ve etkinliği açılmaz, süresi geçmiş QR ve ikinci yoklama reddedilir |
| 10–13 | Yetersiz tasarımcıyla takım oluşmaz, tema erken okunmaz, ayrılan üye erişimini kaybeder, geç teslim engellenir |
| 14–18 | Jüri puanı ve ağırlığı korunur, onaylı hakediş değişmez, süre düzeltmesi kaydedilir, başkasının ücreti okunmaz |
| 19–24 | Zararlı dosya reddedilir, yeni tema eskiyi etkilemez, GitHub kesintisi işi durdurmaz, iptal belge geçersizdir, oyun yalıtılır, eş zamanlı oylar tek sayılır |

## Bilinen sınırlar

- Canlı site ücretsiz plandadır: 15 dakika ziyaret olmazsa uyur ve ilk açılış yaklaşık bir dakika sürer. Canlıda denenenler [test raporundadır](TEST-RAPORU.md#canlı-site).
- Brevo ile "Başvurun alındı" iletisinin gerçek kutuya ulaştığı yerel kopyadan doğrulandı. Kabul e-postası yalnızca taklit posta servisiyle denendi.
- S3 deposu ve ClamAV denenmedi. Otomatik testlerde yerel depo ve taklit yanıtlar kullanılır.
- S3 tanımlı olmayan demoda yüklenen dosyalar sunucunun geçici diskindedir ve yeniden dağıtımda silinebilir.
- Yapay zekâ puanının isabeti gerçek başvurularla ölçülmedi. Puan öneridir, karar organizatöründür.
- İki adımlı doğrulama yoktur.
- Ödeme kaydı tutulur, banka transferi yapılmaz.
- Canlı paylaşım ekranı 15 saniyede bir yenilenir.
- Bu sürümden önce arşivlenen etkinliklerde ekip, takım ve sayı bölümleri görünmez, çünkü arşiv kaydı sonradan değiştirilmez.
- Güvenliğe ilişkin kabul edilen riskler [tehdit analizindedir](TEHDIT-ANALIZI.md#kabul-edilen-riskler).
