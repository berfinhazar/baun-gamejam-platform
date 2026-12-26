# Yönerge gereksinim durumu

> Bu tablo eski denetimi gösterir. Sonraki geliştirmeler ve güncel test kapsamı [teslim notlarında](TESLIM.md) yer alır.

**Denetim tabanı** `main@60ec7b9` · 9 Aralık 2026. Aşağıdaki durumlar PDF’deki maddenin tamamını kapsar. Bir tablo, ekran veya tek bir alt işlem bütün maddeyi karşılamaz. `—` o maddeyi doğrudan doğrulayan otomatik test bulunmadığını gösterir.

## Fonksiyonel ve teknik maddeler

| PDF | Durum | Çalışan kapsam ve açık parça | Kod | Kanıt |
|---|---|---|---|---|
| 01 | Kısmi | Çoklu etkinlik rolleri, hesap ve profil, parola değişikliği ve token tüketimi. Kendi kendine parola sıfırlama isteği açık. | `src/modules/identity`, `src/app/panel` | `tests/identity.test.ts`, `tests/policy.test.ts` |
| 02 | Kısmi | Etkinlik taslağı, yayın, arşiv ve palet sürümleri. Kopyalama, tam tema medyası ve yayın ön izlemesi açık. | `src/modules/events`, `src/theme` | `tests/database.test.ts`, `tests/policy.test.ts` |
| 03 | Kısmi | Üniversite adresi kodu, alanlar, özel PDF tarama/depolama ve tekillik. Tam sonuç takibi ile dış servis uçtan uca testi açık. | `src/modules/admissions/form.ts`, `service.ts`, `src/modules/delivery/storage.ts` | `tests/database.test.ts`, `tests/event-workflows.test.ts` |
| 04 | Kısmi | Bağımsız not/puan, sürümlü ölçütler, kategori filtresi, sınıf ve önceki ret göstergesi. GitHub özeti, detaylı filtre, sayısal öncelik ve dışa aktarma açık. | `src/modules/admissions/selection.ts`, `ranking.ts`, `src/app/panel/etkinlikler/[id]/basvurular` | `tests/selection.test.ts` |
| 05 | Kısmi | Kota kilidi, davet, aktivasyon, katılım cevabı, outbox ve tekrar deneme. Yedeğin otomatik çağrılması ve eşzamanlı kabul testi açık. | `src/modules/admissions/review.ts`, `src/worker/email.ts` | `tests/identity.test.ts` yalnızca token |
| 06 | Kısmi | Planlama, çoklu eğitmen, URL materyali, soru/yanıt, değerlendirme. Dosya materyali, tam takvim ve değişiklik bildirimleri açık. | `src/modules/operations/service.ts`, `src/modules/training/classroom.ts`, `src/app/panel/egitimler` | — |
| 07 | Kısmi | Tarifeler, dakika hesabı, sürümlü onay, ödeme ve bütçe kaydı. Ayrıntılı rapor ve uçtan uca mali kontrol açık. | `src/modules/training/actions.ts`, `rules.ts`, `src/app/panel/hakedis` | `tests/training.test.ts` |
| 08 | Kısmi | Manuel/QR yoklama, tekillik, geçmiş ve kişisel devam. Otomatik devamsızlık uyarıları eksik. | `src/modules/operations/service.ts`, `src/app/yoklama` | `scripts/verify-workflows.ts` |
| 09 | Yok | Şema ve seed alanları var. Katılımcı giriş ve gizlilik akışı henüz yok. | `src/db/schema/teams.ts`, `src/db/seed.ts` | — |
| 10 | Kısmi | Kategori dağılımı, ön izleme ve yayın, üyelik erişimi. Ayrıntılı manuel ekip değişikliği ve logo akışı açık. | `src/modules/operations/service.ts`, `src/app/panel/takim` | `tests/database.test.ts`, `tests/event-workflows.test.ts` |
| 11 | Kısmi | Zaman korumalı tema, süre uzatma, görev, Devlog, destek isteği. Ayrıntılı görev atama ve destek işlemleri açık. | `src/modules/events/public.ts`, `src/modules/jam/actions.ts` | — |
| 12 | Kısmi | Sürümlü bağlantı teslimi, jüri seçimi, yayın, izole iframe. Görsel/oyun paketi yükleme, açma ve tarama hattı açık. | `src/modules/jam/actions.ts`, `src/app/etkinlik/[slug]/oyun`, `deploy/Caddyfile` | — |
| 13 | Kısmi | Kriter, atama, taslak ve kesin puanlama, sonuç ve halk oyu. Eşzamanlı oy ve uçtan uca jüri doğrulaması açık. | `src/modules/jam/jury.ts`, `actions.ts` | `tests/policy.test.ts` yalnızca politika |
| 14 | Kısmi | Zamanlanmış kamu duyuruları ve e-posta outbox. Rol hedefleme, okunma, şablon ve hatırlatma akışları tamamlanmadı. | `src/modules/operations/service.ts`, `src/modules/events/public.ts`, `src/worker/email.ts` | — |
| 15 | Yok | Medya tabloları mevcut. Sosyal duvar, moderasyon ve görünürlük işlevleri yok. | `src/db/schema/community.ts` | — |
| 16 | Kısmi | Sahibe özel PDF, QR, şablon, doğrulama ve iptal. Ödül belgesi ve koşula bağlı otomatik toplu üretim açık. | `src/modules/certificates/actions.ts`, `src/app/api/sertifika/[id]/route.ts` | `scripts/verify-workflows.ts` |
| 17 | Kısmi | Sponsor, nakdi/ayni destek, bütçe, gider/gelir ve eğitmen ödemesi. Envanter, alan, ikram ve görevler açık. | `src/modules/operations/service.ts`, `src/modules/training/actions.ts` | — |
| 18 | Kısmi | Arama/yıl, arşiv teması ve bazı kamusal anlık görüntüler. Tam medya, ekip ve istatistik kapsamı açık. | `src/app/arsiv`, `src/modules/events/service.ts` | `tests/database.test.ts` |
| 19 | Kısmi | Başvuru, eğitim, yoklama, bütçe ve teslim CSV özetleri. Tam demografik analiz, karşılaştırma, grafik, Excel/PDF açık. | `src/app/api/rapor/[id]/route.ts` | — |
| 20 | Kısmi | Tarihler, kota, alan, tema, tarife ve jüri kriterleri düzenlenebilir. Yaratıcı girdiler ve bazı eşik/yapılandırma akışları eksik. | `src/modules/events/service.ts`, `src/modules/jam/jury.ts`, `src/modules/training/actions.ts` | `tests/selection.test.ts`, `tests/event-workflows.test.ts` |
| 21 | Kısmi | Modüler TS, SQL migrasyonları, kısıtlar ve kritik transaction örnekleri. Yedekleme geri yükleme ve tüm yarış koşulları açık. | `src/db/schema`, `drizzle`, `docs/ER.md` | `tests/database.test.ts` |
| 22 | Kısmi | Oturum, Argon2id, iptal, token, giriş limiti ve kaynak yetkileri. Tüm rol uçları için entegrasyon kapsamı açık. | `src/modules/identity`, `src/app/api/auth` | `tests/identity.test.ts`, `tests/policy.test.ts` |
| 23 | Kısmi | Parametreli sorgu, doğrulama, origin, güvenlik başlıkları ve denetim kayıtları. Tam tehdit analizi ve mutasyon denetimleri açık. | `src/app/api`, `deploy/Caddyfile`, `src/db/schema/operations.ts` | `tests/event-workflows.test.ts`, `tests/identity.test.ts` |
| 24 | Kısmi | Transkript kontrolleri, yetkili indirme, özel S3, ClamAV akışı, ayrı oyun origin’i. Zararlı dosya, paket hattı, medya ve saklama politikası testleri açık. | `src/modules/delivery/storage.ts`, `src/app/api/transkript`, `deploy/Caddyfile` | — |
| 25 | Kısmi | Duyarlı arayüz, tema, durumlar ve 19 birim/entegrasyon testi. Tam rol taraması, Lighthouse ve performans kanıtı açık. | `src/app`, `tests` | Vitest |
| 26 | Kısmi | Alt kabul senaryolarının bir bölümü doğrudan, bir bölümü yalnızca kural veya DB seviyesinde kapsanıyor. | Bu belgedeki kabul tablosu | Aşağıda |
| 27 | Kısmi | Git geçmişi, README, ER, Compose, migrasyon ve üç sentetik etkinlik. Canlı HTTPS, tam rapor, tehdit analizi ve yedek geri yükleme açık. | `README.md`, `docs`, `compose*.yaml`, `src/db/seed.ts` | `tests/database.test.ts` |

## Kritik kabul senaryoları

| No | Durum | Uygulama | Doğrudan kanıt veya eksik |
|---|---|---|---|
| 01 | Tam | Başvuru DB tekilliği | `tests/database.test.ts` aynı öğrenci/e-posta mükerrerliğini reddeder |
| 02 | Kısmi | `src/modules/admissions/review.ts` kota kilidi | Gerçek PostgreSQL üzerinde iki paralel kabul testi yok |
| 03 | Kısmi | `src/modules/admissions/ranking.ts` önceki yıl ret tespiti | Sentetik iki farklı yıl testi yok |
| 04 | Kısmi | `src/modules/admissions/review.ts`, `src/worker/email.ts` | Hatalı SMTP sonrası kabul ve retry entegrasyonu yok |
| 05 | Tam | `src/modules/identity/credentials.ts` | `tests/identity.test.ts` aynı tokenı eşzamanlı tüketir |
| 06 | Kısmi | `src/app/api/transkript/[id]/route.ts` | Başka organizatörle gerçek imzalı URL testi yok |
| 07 | Kısmi | `src/modules/identity/policy.ts` | `tests/policy.test.ts` etkinlik sınırı, tüm uçlar kapsam dışı |
| 08 | Tam | `src/modules/operations/service.ts` | `scripts/verify-workflows.ts` süresi dolmuş QR reddi |
| 09 | Tam | `src/modules/operations/service.ts` | `scripts/verify-workflows.ts` tek kayıt için paralel istek |
| 10 | Tam | `src/modules/operations/service.ts` takım dağıtımı | `tests/event-workflows.test.ts` eksik tasarımcı |
| 11 | Kısmi | `src/modules/events/public.ts` yayına kadar tema filtresi | Tarih öncesi HTTP/veri sızıntısı testi yok |
| 12 | Kısmi | `src/modules/identity/access.ts` ve takım üyeliği zamanları | `tests/policy.test.ts` aktif üyelik kuralı, ayrılma uçtan uca yok |
| 13 | Kısmi | `src/modules/jam/actions.ts` teslim süresi denetimi | Geç teslim entegrasyon testi yok |
| 14 | Kısmi | `src/modules/jam/jury.ts` sahiplik ve kesinleşme | `tests/policy.test.ts` politika testi, mutasyon testi yok |
| 15 | Kısmi | `src/modules/jam/jury.ts` jüri ağırlığı denetimi | `tests/selection.test.ts` aday ağırlığını kapsar, jüri formu testi yok |
| 16 | Kısmi | `src/modules/training/actions.ts` onay sürümü ve tarife anlık görüntüsü | `tests/training.test.ts` hesap testi, eski onayı koruma testi yok |
| 17 | Kısmi | `src/modules/training/actions.ts` süre ve düzeltme audit kaydı | Audit satırını okuyan entegrasyon testi yok |
| 18 | Kısmi | `src/app/panel/hakedis/page.tsx` kullanıcıya özel sorgu | İkinci hesapla HTTP testi yok |
| 19 | Kısmi | `src/modules/delivery/storage.ts` tür, boyut, magic bytes, ClamAV | Gerçek tarayıcıyla zararlı dosya reddi testi yok |
| 20 | Kısmi | `src/modules/events/service.ts` tema sürümü ve dondurulmuş arşiv | `tests/database.test.ts` arşiv ve kapsam kısıtları, tema değiştirme E2E yok |
| 21 | Yok | GitHub özet servisi yok | API kesinti testi yok |
| 22 | Tam | `src/app/sertifika/[code]`, PDF erişim ucu | `scripts/verify-workflows.ts` iptal sonrası kamu doğrulaması ve PDF erişimi |
| 23 | Kısmi | `deploy/Caddyfile`, `src/app/etkinlik/[slug]/oyun/[game]/page.tsx` | Origin ve iframe ayarları, tarayıcı izolasyon entegrasyon testi yok |
| 24 | Kısmi | `src/modules/jam/actions.ts` ödül kilidi ve DB oy tekilliği | Gerçek eşzamanlı oy testi yok |

## Gizlilik denetimi

- İzlenen `.env` dosyaları `.env.example` ve `.env.production.example`. Üretim örneği boş sır değerleri ve örnek alan adları kullanıyor. Geliştirme örneğindeki `local_only` yerel örnek DB parolası.
- `deploy/Caddyfile` host adlarını ortam değişkenlerinden okur.
- `git grep -Il` ile özel anahtar, yaygın GitHub/AWS/Slack belirteçleri, üniversite e-postası ve 11 haneli sayı için tarama yapıldı. Sayı deseni `tests/identity.test.ts` içindeki sentetik test sırrını işaretledi. İncelenen eşleşmelerde gerçek öğrenci verisi veya üretim sırrı saptanmadı. Bu tarama bir biçim ve örnek kontrolüdür.
- Yükleme, kişisel not, yerel ortam ve üretilen test çıktıları commit kapsamına girmiyor.

## Komut kanıtı

Temiz dalda verilen zincir, `npm ci` ile 199 paket kurdu ve 206 paketi taradı. Çıktı `found 0 vulnerabilities` ve iki eski `@esbuild-kit` paketi için kullanımdan kaldırılma uyarısı içeriyordu. Typecheck `✓ Types generated successfully` ile geçti. Zincir `npm error Missing script: "lint"` nedeniyle 1 koduyla durdu. Test ve build ayrıca çalıştırılır.

Smoke taraması rota ve görünür kontrol keşfi yapar. Dış istekler engellenir. Yazma, dosya indirme ve bağlama özel kontroller rol başına ek raporda yer alır. Tam form ve dosya işlemleri ayrı sentetik fixture ve iş kuralı testleri gerektirir. Lighthouse eşikleri için ölçüm henüz yok.

Ayrı temel kaynak derlemesi başarılı oldu. Denetim dizinindeki bağımlılıklara sembolik bağlantı kullanıldığı için 27 dosya standalone izleme kökü dışında kaldı. Bu çalışma yalnız derleme kanıtıdır. Test komutu 6 dosya ve 19 testin geçtiğini raporladı. Playwright testleri eklenirken bağımlılık kurulumu tamamlanmadan tetiklenen ilk derleme eksik modül hatası verdi. Bağımlılık kurulduktan sonra denetim dalında typecheck geçti.

İlk Chrome taramasında, **giriş formu istemci kodu hazır olmadan gönderilirse tarayıcı varsayılan GET isteğine form alanlarını ekliyor**. Yalnızca sentetik veride gözlendi. Bu bir kimlik bilgisi sızıntısı riski. İlk ziyaretçi denemesinde ayrıca geçiş sırasında iki `main` düğümü bulundu ve testin görünür içerik seçicisi daraltılmalı. Tarama yeşil kabul edilmedi. Yazma, dosya yükleme ve ödeme kapsamı da bu taramayla tamamlanmadı.
