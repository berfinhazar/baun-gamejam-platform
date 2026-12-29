# BAÜN Oyun Geliştirme Kampı ve Game Jam

Balıkesir Üniversitesi için oyun geliştirme kampı ve Game Jam yönetim platformu. Başvuru, aday seçimi, eğitim, takım, oyun teslimi, jüri ve arşiv tek yerde yürür.

**Canlı site:** https://baungamejam.onrender.com

![Ana sayfa](docs/gorseller/ana-sayfa.jpg)

## Hızlı inceleme

1. [Hoca girişini](https://baungamejam.onrender.com/hoca) aç. Demo hesabı formda hazır gelir, **Hoca paneline gir** düğmesine basman yeterli.
2. **Sıralı listeyi aç ve seç** bağlantısında 70 kurgu başvuruyu yapay zekânın önerdiği puana göre sıralı gör. Her adayın gerekçesi, yanıtları ve transkripti yanındadır.
3. 24 kişilik kontenjan için adayları işaretle, gerekçeyi yaz ve onayla. Kabul e-postası ancak bu onaydan sonra gider.
4. Aday tarafını görmek için [başvuru formunu](https://baungamejam.onrender.com/kayit), biten bir etkinlik için [arşivi](https://baungamejam.onrender.com/arsiv) aç.

Site bir süre ziyaret edilmezse uyur, ilk açılış yaklaşık bir dakika sürebilir. Bütün adaylar, notlar ve transkriptler uydurmadır.

| Aday sıralaması | Mobil menü |
|---|---|
| <img src="docs/gorseller/aday-siralamasi.jpg" alt="Puana göre sıralı aday listesi ve onay alanı" width="620"> | <img src="docs/gorseller/mobil-menu.jpg" alt="Tam ekran açılan mobil menü" width="190"> |

## Öne çıkanlar

- **Yapay zekâ destekli seçim, insan kararı:** Yalnızca izin veren adayın maskelenmiş yanıtları, GANO değeri ve açık GitHub depoları değerlendirilir. Yapay zekâ kabul veya ret veremez, karar hocanındır.
- **Etkinliğin bütün adımları:** Eğitim ve QR yoklama, dengeli takım kurma, zamanı gelince açılan yarışma teması, oyun yükleme ve tarayıcıda oynama, jüri puanı, sertifika, bütçe ve istatistik.
- **Güvenlik ve gizlilik:** Etkinlik bazlı roller, şifreli öğrenci numarası, süreli saklama, denetim kaydı ve ayrı bir alanda çalışan oyunlar.
- **Tasarım:** Gece mavisi ve altın renkli macera dünyası, açık ve koyu tema, kaydırdıkça duyulan ve kapalı başlayan sesler, mobilde tam ekran menü.

**Teknolojiler:** Next.js, TypeScript, PostgreSQL, Drizzle, Better Auth, OpenAI, Brevo, Vitest, Playwright, GitHub Actions, Render

## Belgeler

| Konu | Belge |
|---|---|
| Kurulum ve yayın | [Canlı yayın adımları](docs/CANLI-YAYIN.md), [demo ve sunum akışı](docs/TESLIM.md) |
| Mimari, teknoloji gerekçeleri | [MIMARI.md](docs/MIMARI.md), [ER diyagramı](docs/ER.md), [uç noktalar](docs/API.md) |
| Güvenlik | [Tehdit analizi](docs/TEHDIT-ANALIZI.md), [yetki matrisi](docs/YETKI-MATRISI.md) |
| Yapay zekâ ön puanlaması | [YAPAY-ZEKA.md](docs/YAPAY-ZEKA.md) |
| Kalite | [Test raporu](docs/TEST-RAPORU.md), [gereksinim durumu ve bilinen sınırlar](docs/GEREKSINIM-DURUMU.md) |
| İşletim | [Yedekleme](docs/YEDEKLEME.md), [sürüm notları](docs/SURUM-NOTLARI.md) |

Kaynaklar:

- [SQL migrasyonları](drizzle)
- [Şema modülleri](src/db/schema)
- [Sentetik seed](src/db/seed.ts)

## Geliştirme

Node.js 22.12+ ve Docker Compose v2 kullanın. Geliştirme veritabanı yalnızca loopback adresinde yayımlanır.

```sh
cp .env.example .env
# .env dosyasındaki BETTER_AUTH_SECRET için rastgele bir değer üretin.
openssl rand -hex 32
npm ci
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait
npm run db:migrate
npm run db:seed
npm run dev
```

Uygulama yerelde http://localhost:3000 adresinde açılır. Seed sentetik rol profilleri, üç örnek etkinliğin tarih ve tema kayıtlarını, form ve takım kurallarını oluşturur. Tarihler ilk çalıştırma anına göre belirlenir. Tekrarlanan seed mevcut kayıtları korur. İsteğe bağlı `DEMO_PASSWORD` değerini 12–128 karakter olarak tanımlayıp seed komutunu çalıştırırsanız yedi sentetik profil giriş yapabilir. Örnek kullanıcı `organizer@gamejam.example.test` ve parola sizin belirlediğiniz değerdir. `APP_DATA_KEY` tanımlıysa seed 70 kurgu başvuru da ekler. Seed mevcut giriş parolalarını değiştirmez. Yalnızca `DEMO_ACCESS=true` olan ayrı demoda parolalar `DEMO_PASSWORD` ile eşitlenir. Seed çalıştırıcısı yalnızca `APP_ENV=development` veya `APP_ENV=test` kabul eder. Demo seed için ayrı geliştirme ya da test veritabanı kullanın.

## Şema değişiklikleri ve test

```sh
npm run db:generate -- --name=degisiklik_adi
npm run db:diagram
npm run typecheck
npm test
npm run build
```

Vitest varsayılan olarak bellekte PGlite açar. Eş zamanlılık senaryolarını gerçek bağlantılarla yarıştırmak için boş bir PostgreSQL sunucusu verin. Her test dosyası kendi geçici veritabanını kurar ve siler.

```sh
TEST_DATABASE_URL=postgresql://kullanici:parola@127.0.0.1:5432/postgres npm test
npm run test:e2e
npm run measure
```

Aynı denetimler her pull request'te `.github/workflows/kontrol.yml` ile çalışır. Ölçümler [test raporundadır](docs/TEST-RAPORU.md).

## Compose dosyaları

- `compose.yaml` ortak PostgreSQL servisini, sağlık kontrolünü ve kalıcı veri birimini tanımlar.
- `compose.dev.yaml` geliştirme veritabanını yalnızca yerel makinede erişilebilir kılar.
- `compose.prod.yaml` VPS için web, migrasyon ve Caddy servislerini ekler. `admissions` profili e-posta worker'ı ve ClamAV'ı açar.

## VPS kurulumu

Hetzner veya DigitalOcean VPS üzerinde Docker Engine ve Compose kullanın. Web ve oyun alt alan adlarının A/AAAA kayıtlarını sunucuya yönlendirin. IPv6 kaydı kullanılıyorsa VPS IPv6 üzerinden ulaşılabilir olmalıdır. Dışarıya 80/TCP, 443/TCP ve HTTP/3 için 443/UDP açın. Üretim veritabanı Compose ağı içinde kalır. Geliştirme ve üretim Compose projeleri kendi ağ ve veri birimlerini kullanır.

```sh
cp .env.production.example .env.production
chmod 600 .env.production
# .env.production içinde iki ayrı host ve üretime özel DB kimlik bilgilerini tanımlayın.
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml up -d --build
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml ps
```

`DATABASE_URL` ana makine olarak `db` kullanır. URL'de özel karakter içeren parola yüzde kodlamasıyla yazılır. Compose, web sürecinden önce tek seferlik migrasyon servisini çalıştırır. Caddy DNS kayıtları kullanılabilir olduğunda TLS sertifikalarını alır. Oyun alt alan adı yalnızca salt okunur oyun varlığı birimine erişir ve web API'sine proxy uygulamaz. Yüklenen oyun paketleri web sunucusunda imzalı `/oyun-dosyasi` adresinden, `sandbox` ile opak origin içinde açılır. Better Auth oturum çerezleri web hostuna özeldir. Üretim Compose, `BETTER_AUTH_URL` değerini `WEB_HOST` üzerinden HTTPS olarak ayarlar. `BETTER_AUTH_SECRET` ayrı bir üretim sırrı olmalıdır. Yedekleme adımları [YEDEKLEME.md](docs/YEDEKLEME.md) belgesindedir.

## İlk yönetici ve oturum

İlk yönetici normal kayıt formu üzerinden oluşturulmaz. Ortamda `ADMIN_EMAIL`, `ADMIN_NAME` ve `ADMIN_PASSWORD` değişkenlerini doldurup yerelde `node --import tsx scripts/bootstrap-admin.ts` çalıştırın. VPS üzerinde aynı değerleri mevcut kabuk ortamından aktarın.

```sh
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml run --rm \
  -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PASSWORD migrate node --import tsx scripts/bootstrap-admin.ts
```

Giriş ekranı `/giris`, panel `/panel` ve hesap ayarları `/hesap` adresindedir. Yönetici `/panel/hesaplar` üzerinden hesap durumunu yönetir. Pasifleştirme DB oturumlarını siler ve denetim kaydı oluşturur. Better Auth oturumları sekiz saat geçerlidir. Üretimde `Secure`, `HttpOnly`, `SameSite=Lax` ve hosta özel çerez kullanılır. İstek origin'i sunucuda doğrulanır. Giriş denemeleri IP ve hesap bazında atomik PostgreSQL sayaçlarıyla sınırlandırılır. `TRUST_CADDY_PROXY` yalnızca web portunun kapalı olduğu ve Caddy'nin `X-Real-IP` başlığını değiştirdiği üretim yapılandırmasında kullanılır.

Parola belirleme sayfası `/baglanti`, aktivasyon ve sıfırlama tokenlarını tüketir. Kullanıcı yeni bağlantıyı `/sifremi-unuttum` sayfasından ister, ileti e-posta kuyruğundan gider. Kaynak yetkisi, rol ve etkinliğe ek olarak başvuru sahibi, takımın aktif üyesi, hakediş sahibi veya jüri ataması gibi DB kayıtlarından hesaplanır. Yazma servisleri bu kontrolleri işlemin içinde yeniden uygular.

## Teknik seçimler

Drizzle SQL migrasyonlarının ve PostgreSQL kısıtlarının incelenebilmesini sağlar. Uygulama tabloları alanlara ayrılmıştır. Etkinlikle ilişkili anahtarlar kapsamı DB seviyesinde korur. İstek bağlamına, saate ve satır gruplarına bağlı kurallar servislerde uygulanır. Next.js standalone çıktısı VPS üzerinde küçük bir web imajı sağlar. Geliştirme ve derleme komutları Webpack kullanır. Turbopack CSS işleyicisinin bu ortamda geçici port açması engellendi. Caddy web ve oyun için ayrı TLS origin'leri ve ayrı HTTP politikaları uygular.

[Drizzle migrasyon üretimi](https://orm.drizzle.team/docs/drizzle-kit-generate) · [Next.js standalone çıktısı](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)

Better Auth, Drizzle adaptörü ve Argon2id ile mevcut kimlik tablolarına bağlanır. Tema paleti yalnız izinli hex renkleri ve WCAG AA metin kontrastını kabul eder. Açık ve koyu mod altbilgideki düğmeyle seçilir. Geçersiz veya eksik temada temel palet kullanılır.

## Etkinlik, başvuru ve organizasyon akışları

Sistem yöneticisi panelden etkinlik oluşturur. Etkinlik organizatörü aşamaları, kategorileri, form alanlarını, temayı ve depolama kotasını kaydeder. Kamu sayfası `/etkinlik/<adres-kodu>` adresinde açılır. Başvuru, yalnız yapılandırmada izin verilen üniversite e-posta alanları ve açık başvuru dönemiyle çalışır. `student_email_domains` tablosuna kurumun teyit ettiği alan adını ekleyin. Seed yalnızca sentetik `students.gamejam.example.test` kaydını sağlar. Organizatör doğrulanan e-posta ile öğrencilik kanıtını ayrı değerlendirir. Adaylar yapılandırılan ölçütler, bonuslar ve kategori kontenjanlarıyla sıralanır. Belge incelemesini yetkili kişi yapar.

Başvuru dosyaları için özel S3 bucket, erişim anahtarları ve ClamAV gerekir. SMTP ile teslim için `SMTP_URL` ve `SMTP_FROM` ayarlanır. SMTP portları kapalı sunucularda `SMTP_URL` yerine `BREVO_API_KEY` kullanılır. `APP_DATA_KEY` ayrı ve kalıcı 32 baytlık anahtardır. Üretim ortamında aşağıdaki profil dosya tarama ve SMTP worker servislerini açar.

```sh
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml --profile admissions up -d --build
```

Gönderici için SMTP erişimi bulunan ve kullanmaya yetkili olduğun bir hesap veya işlem e-postası hizmeti yeterlidir. Gönderici ve öğrenci alan adları ayrı ayarlardır. Üretimde öğrenci alan adını üniversiteyle doğrulayıp etkinleştir. Ortak ders veritabanına gerçek SMTP bağlama.

1. Yalnız sunucudaki `.env.production` dosyasında `SMTP_FROM` değerine onaylı göndericiyi, `SMTP_URL` değerine sağlayıcının bağlantı bilgilerini gir. Biçim `smtps://kullanici:uygulama-parolasi@smtp.example.org:465` veya STARTTLS için `smtp://kullanici:uygulama-parolasi@smtp.example.org:587`. Kullanıcı ve parola bileşenlerini URL için ayrı ayrı kodla.
2. Yukarıdaki `admissions` profiliyle e-posta işçisini başlat. Web ve işçi aynı veritabanını ve `APP_DATA_KEY` değerini kullanmalıdır.
3. İzinli bir öğrenci hesabıyla 15 dakikalık kodu, başvuru alındı iletisini ve kabul akışını ayrı ayrı denetle. SMTP kabulü gelen kutusuna ulaşıldığını kanıtlamaz. İşçi başarısız gönderimi artan aralıklarla en fazla altı kez dener.

Yerelde, erişilebilir S3 ve ClamAV servisleri ile SMTP ayarları yapıldıktan sonra `npm run worker:email` çalıştırılır. Üretimde ClamAV imzalarının inmesi tamamlanana kadar yüklemeler işleme alınmaz. SMTP işi PostgreSQL outbox üzerinden yeniden denenir. Sunucuya teslim sonucu belirsiz kalırsa SMTP tekrarında çift e-posta ihtimali vardır. Mac üzerinde sertifika PDF'leri için `CERTIFICATE_FONT_PATH` geçerli bir TrueType font yoluna ayarlanabilir. VPS imajı DejaVu ile gelir.

Organizasyon araçları eğitim planı, QR/manuel yoklama, dengeli takım ön izlemesi ve yayını, yarışma teması ve süre uzatımı, duyuru, sponsor, bütçe, teslim, jüri ve sertifika ekranlarına bağlanır. Takım HTML5 oyununu ZIP olarak yükler. Paket denetlenir, açılır ve yayın onayından sonra yalıtılmış çerçevede oynanır.

## Açık kapsam

S3 deposu ve ClamAV denenmedi. Canlı site ve gerçek e-posta otomatik testlerde değil, elle denendi. Tam liste [gereksinim durumu](docs/GEREKSINIM-DURUMU.md#bilinen-sınırlar) belgesindedir.

## Yerelde oyun önizlemesi

Ana sayfa yayımlanan etkinliği ve oyunları PostgreSQL'den getirir. Kaydırma ilerlemesi sahneyi hareket ettirir. Oyun kartları fareye tepki verir. Sentetik seed, arşive özgün **Kayıp Sinyal** oyununu ekler.

Yerel oyunu site içinde açmak için web uygulamasını `127.0.0.1:3318` adresinde ve oyun sunucusunu farklı bir origin olan `localhost:3319` adresinde çalıştır. Örnek oyunun yerel sunucusu yalnızca kendi sabit oyun dosyasına hizmet eder.

```sh
node scripts/preview-games.mjs
```

Ayrı terminalde DB ve kimlik ortamı yüklüyken:

```sh
BETTER_AUTH_URL=http://127.0.0.1:3318 GAMES_ORIGIN=http://localhost:3319 npm run dev -- --hostname 127.0.0.1 --port 3318
```

Üretimde oyun origin'i HTTPS gerektirir. Yerel oyun sunucusu geliştirme önizlemesi içindir.
