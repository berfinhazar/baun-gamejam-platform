# Faz 0 · Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu

## Kısa plan ve kapsam

PDF'deki 01–27 numaralı gereksinimler teslim kapsamını, PDF'nin 26. maddesindeki 01–24 senaryoları kabul koşullarını belirler. Ek prompt teknoloji yığınını, görsel yönü ve faz sırasını belirler. Bu fazın çıktısı mimari, veri modeli, yetki sınırları ve görsel tasarımdır. Uygulama iskeleti, migrasyonlar ve çalışma zamanı doğrulaması Faz 1'de başlar.

## Mimari kararlar

- **Modüler monolit.** Next.js App Router ve strict TypeScript. Sunucu bileşenleri okumaları, Server Actions ve Route Handlers giriş noktalarını sağlar. Akış `giriş → Zod → kimlik ve politika → servis → repository → PostgreSQL` şeklindedir. Servis işlemin sınırını belirler. Repository, kapsamlı sorgular ve veri eşlemelerinden sorumludur. Web uygulaması ile aynı alan modüllerini kullanan ayrı worker süreci, tek repo ve ortak veritabanıyla işletilir.
- **PostgreSQL ve Drizzle.** Açık SQL migrasyonlarıyla benzersizlik, bileşik yabancı anahtar ve satır kilitleri denetlenebilir. Etkinliğe ait ilişkilerde uygun yerlerde `(event_id, resource_id)` bileşik anahtarı etkinlikler arası bağlantıyı önler. Sorgularda etkinlik, durum, tarih ve sayfalama sırasına göre indeksler kullanılır. UTC zaman damgaları arayüzde etkinlik saat dilimine dönüştürülür.
- **Better Auth ve Argon2id.** İptal edilebilir veritabanı oturumları, güvenli çerez ve sunucu tarafı izin kontrolü. E-posta doğrulama, aktivasyon ve parola sıfırlama tokenları süreli ve hash'li tutulur, kullanım atomik olarak kaydedilir. Hesap pasifleştirme oturumları iptal eder. Aynı e-posta için mevcut hesap yeniden kullanılır. Yeni adayın başvuru ve sonuç ekranına doğrulanmış e-posta üzerinden süreli erişim verilir. Parolalı katılımcı hesabı kabulde açılır ve aktivasyon bağlantısı gönderilir.
- **Öğrencilik doğrulaması.** Kurumun teyit ettiği öğrenci e-posta alan adları yönetilebilir. Alan adı ve posta sahipliği doğrulanır. Yetkili organizatör, transkript veya geçerli öğrencilik belgesi üzerinden aktif öğrencilik kanıtını inceler. Kanıt yetersizse aday beklemede kalır ve ek belge istenir. Karar ve inceleyen kişi denetlenebilir. OBS entegrasyonu kapsam dışıdır.
- **Yapılandırma ve arşiv.** Etkinlik ayarları, form, kriter, tema ve sertifika şablonları sürümlenir. Başvurular gönderildikleri form sürümüne, değerlendirmeler kendi kriter sürümüne bağlanır. Yayın ön izlemesi taslak sürümü yetkili kullanıcıya gösterir. Arşiv yayınlandığında etkinliğin kamuya açık içeriği, sonuçları ve tema sürümü sabitlenir. Etkinlik kopyalama ayarları kopyalar ve yeni etkinlik için tarihlerin, kotaların ve yayın ayarlarının onaylanmasını gerektirir.
- **Kuyruk ve kesinti yönetimi.** Kabul, audit ve outbox aynı işlemde yazılır. Worker outbox kayıtlarını pg-boss üzerinden işleyip SMTP durumunu kaydeder. İş kimliği tekrar işlemeyi sınırlar. SMTP zaman aşımında sağlayıcının teslim durumu kesin bilinmeyebilir. Tarihli tema ve sonuçlar sunucu saati ve yayın durumuyla her okumada denetlenir. Bildirimler ve davet süresi işleri kuyrukta çalışır. GitHub entegrasyonu zaman aşımı, sınırlı tekrar ve devre kesici kullanır. Aday incelemesi GitHub verisi olmadan devam edebilir.
- **Dosya ve oyun izolasyonu.** S3 uyumlu karantina, özel ve genel alanlar. Dosya boyutu, MIME, içerik ve kota denetlenir, ClamAV taramasından geçen dosya erişime açılır. Özel dosyalar kaynak bazlı kontrolden sonra kısa ömürlü imzalı URL ile sunulur. HTML5 paketleri dağıtım öncesi tip, açılmış boyut ve dosya yolu denetiminden geçer. Oyunlar ana uygulamadan ayrı, uygulama çerezi taşımayan origin'de ve `sandbox="allow-scripts"` iframe içinde çalışır. Oyun origin'i kendi CSP'sini uygular.
- **Güvenlik ve işletim.** Sunucuda giriş ve API hız sınırı, mutasyonlarda origin/CSRF kontrolü, güvenli çıktı üretimi, CSP ve diğer güvenlik başlıkları kullanılır. Dışa aktarımlara ekranla aynı yetkiler uygulanır. Audit işlem türünü, kaynak kimliğini, aktörü ve gerekiyorsa gerekçeyi tutar. Tokenlar ve özel belge içeriği loglanmaz. Kişisel veri saklama süreleri kurumla teyit edilir ve silme işleri bu yapılandırmayı uygular. Geliştirme, test ve üretim ayrı veritabanı, depolama ve sırlar kullanır.

### Veri bütünlüğü

| İşlem | Koruma |
|---|---|
| Başvuru ve geçmiş ret | Etkinlik + öğrenci kimliği ve etkinlik + normalize e-posta için ayrı UNIQUE. Geçmiş ret eşlemesi doğrulanmış öğrenci kimliğine dayanır. Üniversite kimliği hassas veri olarak korunur. |
| Kabul ve yedek davet | Etkinlik/kategori kota satırı kilitlenir. Aktif davet ve onaylar aynı kota hesabındadır. Ret veya süre dolumu, kontenjan serbest bırakma ve yedek daveti tutarlı işler. |
| Yoklama | Oturum + kullanıcı UNIQUE. Süreli imza oturum ve etkinliğe bağlıdır. Düzeltmeler geçmişe yazılır. |
| Takım | Yeterli aday dağılımı yoksa kayıt üretilmez. Ön izleme ile kesinleştirme arasında kadro yeniden doğrulanır. Etkinlikte tek aktif takım üyeliği kısıtlanır. |
| Teslim | Takım + sürüm UNIQUE. Üyelik ve son tarih yazma işlemi içinde tekrar denetlenir. Jüriye sabitlenen sürüm korunur. |
| Jüri | Atama + oyun sürümü + değerlendirme turu UNIQUE. Kriter ağırlıkları yayınlamada doğrulanır. Kesinleşen değerlendirmeler değişmez. |
| Hakediş | Onaylanan süre, tarife ve tutar anlık görüntü olarak saklanır. Gerekçeli düzeltme yeni kayıt oluşturur. Para tutarları hassas ondalık veya kuruş olarak hesaplanır. |
| Halk oyu | Doğrulanmış hesap başına etkinlik ve ödül kategorisinde UNIQUE. Oylar işlem içinde kaydedilir. Hesap ve istek hız sınırları kötüye kullanımı sınırlar. |

## Önerilen klasör yapısı

```text
src/
  app/                  Kamu sayfaları, oturum, paneller ve API girişleri
  modules/
    identity/ events/ applications/ admissions/
    training/ attendance/ payouts/ creative-inputs/ teams/
    jam/ submissions/ judging/ notifications/
    media/ certificates/ budget/ archive/ reporting/
  components/           Ortak formlar, tablo, durum ve navigasyon bileşenleri
  theme/                Doğrulanan tema tokenları ve erişilebilirlik kuralları
  experience/           Dinamik yüklenen WebGL sahneleri ve scroll yönetimi
  infrastructure/       DB bağlantısı, kuyruk, depolama, SMTP ve audit
  worker/               Outbox, tarama, bildirim ve zamanlanmış görevler
drizzle/                SQL migrasyonları
tests/                  Birim, entegrasyon, E2E ve performans
docs/                   API, tehdit modeli, test raporu ve işletim belgeleri
```

Alan modüllerinde ihtiyaç duyulan `ui`, `service`, `repository`, `schema` ve `policy` dosyaları bulunur. Genel, güvenli hata kodları istemciye döner. Doğrulama hatalarının alan eşlemesi formlarda paylaşılır.

## Veritabanı ER diyagramı

[Tüm tablolar, sütunlar ve yabancı anahtar ilişkileri](ER.md) Faz 1A Drizzle şemasından üretilir.

## Yetki matrisi

| Rol | Kapsam | Temel izinler |
|---|---|---|
| Sistem yöneticisi | Sistem | Hesap, rol atama, etkinlik ve sistem yapılandırması. Hassas içerik erişimi için ayrıca etkinlik rolü ve ilgili kaynak izni gerekir. |
| Organizatör | Atandığı etkinlik | Etkinlik/tema yönetimi, aday inceleme, kendi özel değerlendirme notu, kabul, takımlar, teslim yayını, eğitim/ücret onayı, rapor, moderasyon ve arşiv. |
| Eğitmen | Atandığı etkinlik ve oturum | Materyal, eğitim soruları ve destek talepleri, kendi hakedişi. |
| Yardımcı eğitmen | Atandığı etkinlik ve oturum | Yetkilendirildiği materyal, soru ve destek akışları, kendi hakedişi. |
| Jüri | Atandığı etkinlik ve teslim | Sabit teslim sürümüne erişim, kendi taslağını düzenleme ve kesinleştirme. |
| Katılımcı | Katıldığı etkinlik ve aktif takımı | Eğitim, kendi yoklaması, yaratıcı girdileri, takım alanı, teslim ve kendi sertifikaları. |
| Başvuru sahibi | Kendi başvurusu | Doğrulanmış e-posta erişimiyle başvuru oluşturma/güncelleme, durum görme ve kendi davetine yanıt. |
| Ziyaretçi | Kamuya açık içerik | Yayınlı etkinlik, oyun, arşiv ve sertifika doğrulama. Halk oyu doğrulanmış hesap gerektirir. |

Yetkiler rol, etkinlik, kaynak ve işlem durumu birlikte doğrulandığında verilir. Bir kullanıcının birden fazla rolü olabilir. Takımdan ayrılma özel çalışma alanı erişimini hemen sonlandırır. Kamu arşivi yalnızca yayımlanmasına izin verilen profil alanlarını ve toplulaştırılmış istatistikleri içerir.

## Görsel konsept

> Başlangıç önerisidir. Yayındaki sürüm gece mavisi ve altın renkleri kullanır.

**Oyun dünyasına giriş.** Low-poly arazi ve parçacıklarla kurulan bir kamp haritası, etapları oyun menüsü gibi gösterir. Başlangıç tema paleti seed verisinde gece laciverdi `#0B1020`, yüzey `#151D32`, metin `#F1F5FF`, mint `#65F8BE` ve mor `#BCA4FF` olarak önerilir. Açık temada yüzey için `#F4F6FC`, metin için `#172034` kullanılır. Başlıkta Space Grotesk, gövdede Inter, zaman ve sürüm bilgilerinde IBM Plex Mono önerilir. Tema editörü izinli font ve bölüm tipleri sunar, metin ve yüzey kontrastını yayınlamadan önce denetler.

| Sahne | Hareket ve davranış |
|---|---|
| Ana sayfa | Three.js/R3F düşük poligon sahne ve kamuya açık geri sayım. GSAP ScrollTrigger ile program, eğitmenler, jüri, sponsorlar, SSS ve başvuru. |
| Başvuru | Adım adım form, ilerleme ve alan hataları. Hafif CSS katmanları. Klavye ve mobilde kolay dosya ekleme. |
| Arşiv | Yıl ve etkinlik seçici. Her etkinlik kendi tema sürümüyle açılır. Oyunlar, kazananlar ve galeri kaydırmayla görünür. |
| Oyun | Kapak, galeri, video, takım ve oynanış bilgileri. İzole oynatıcı kullanıcı eylemiyle açılır. |
| Sosyal duvar | Duyarlı medya düzeni, canlı büyük ekran modu ve moderasyon. |
| Sertifika | Numara veya QR üzerinden doğrulama ve erişilebilir durum geri bildirimi. |
| Paneller | Tutarlı, açık/koyu arayüz, sunucuda filtrelenen tablolar ve grafikler. |

Lenis ve ScrollTrigger yalnızca pazarlama sahnelerinde birlikte çalışır. Dokunmatik ve azaltılmış hareket tercihlerinde özel imleç ve scroll bağlama kapanır. Canvas sadece ilgili sayfada dinamik yüklenir ve erişilebilir metin DOM'da kalır. WebGL yoksa CSS/kapak görünümü sunulur. DPR en fazla 2, düşük profilde parçacık sayısı daha azdır. Yükleme göstergesi gerçek varlık ilerlemesini izler. Ses ilk açılışta kapalıdır. Performans hedefleri Lighthouse ana sayfada ≥85, başvuru ve panellerde ≥90, masaüstünde LCP <2,5 sn ve CLS yaklaşık sıfırdır. Ölçüm Faz 6–7'de yapılır.

## Bağımlılıklar ve servisler

| Alan | Seçim |
|---|---|
| Uygulama ve stil | Next.js, React, TypeScript, Tailwind CSS, Zod |
| Veri ve kimlik | PostgreSQL, Drizzle ORM, Drizzle Kit, pg, Better Auth, Argon2id |
| İşler ve iletişim | pg-boss, Nodemailer/SMTP, GitHub API |
| Dosya ve belge | AWS SDK S3 istemcisi, MinIO geliştirme, S3 uyumlu üretim depolaması, ClamAV, file-type, Sharp, PDFKit, qrcode |
| Görsel katman | Three.js, React Three Fiber, drei, GSAP, Lenis, Recharts |
| Rapor ve test | ExcelJS, Vitest, Playwright, k6, Lighthouse |
| Dağıtım | Docker, ayrı web/worker servisleri, PostgreSQL, HTTPS ve ayrı oyun origin'i |

Sürüm pinleri Faz 1'de kurulum ve uyumluluk doğrulamasından sonra kilit dosyasına kaydedilir. Kurumsal e-posta alanları, üretim sağlayıcıları ve saklama süreleri dış yapılandırmadır.

## Fazlar ve doğrulama

| Faz | PDF kapsamı | Kritik kabul senaryoları |
|---|---|---|
| 1 | 01, 20–25 altyapısı. Üç sentetik etkinlik ve demo roller. | Oturum, kapsam, veri kısıtları ve rol altyapısı |
| 2 | 02–05, yapılandırma ve güvenli transkript | 01–07, 19–21 |
| 3 | 06–10 | 08–10, 12, 16–18 |
| 4 | 11–14 | 11, 13–15, 23–24 |
| 5 | 15–19 | 20, 22 |
| 6 | 02 ve 25 görsel katman ile performans | Mobil, klavye, azaltılmış hareket ve WebGL fallback |
| 7 | 21–27 son doğrulama ve teslim | PDF'deki 01–24 senaryolarının tümü, güvenlik, yük, yedek/geri yükleme ve HTTPS |

Faz 0 için belge kontrolü `test -s FAZ-0.md`. Uygulama Faz 1'den itibaren `npm ci`, `docker compose up -d`, `npm run db:migrate`, `npm run db:seed`, `npm run dev`, `npm run typecheck` ve `npm test` komutlarıyla doğrulanacak. Bu scriptler Faz 1 teslimine aittir.

Bu faz PDF 21 ve 27'nin mimari, ER ve yetki dokümantasyonunu başlatır. PDF 01–20 ve 22–26 için tasarım kararları kayıt altındadır. Çalışan işlevler, test sonuçları, GitHub ve canlı HTTPS adresleri sonraki fazların teslimleridir.
