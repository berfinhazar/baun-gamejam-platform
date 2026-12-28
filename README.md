# BAÜN Oyun Geliştirme Kampı ve Game Jam

Next.js ve PostgreSQL ile geliştirilen platform başvuruları, aday seçimini, eğitimleri, takımları, oyun teslimini ve jüri değerlendirmesini etkinlik bazında yönetir.

- [Demo kurulumu, sunum akışı ve doğrulama](docs/TESLIM.md)
- [Canlı yayın adımları](docs/CANLI-YAYIN.md)
- [Faz 0 kararları](docs/FAZ-0.md)
- [Tüm uygulama tablolarının ER diyagramı](docs/ER.md)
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

Migrasyon PostgreSQL üzerinde uygulanır. Vitest, her çalıştırmada ayrı bir PGlite PostgreSQL örneği açar ve aynı migrasyonu uygular. Şema, ER, seed idempotency, kota sınırı, etkinlik kapsamı, takım ön izlemesi ve başvuru benzersizliği bu aşamada kontrol edilir. Kimlik testleri oturum çerezi, iptal, parola tokenının eşzamanlı tüketimi, giriş hız sınırı, etkinlik kapsamı ve tema kontrastını da doğrular. Eş zamanlı kabul, tarih kontrollü teslim ve kotalı işlemler kendi servis fazlarında gerçek PostgreSQL bağlantılarıyla test edilir. DB zamanlarının UTC saklanması, dinamik değerlerin sürümlü konfigürasyonda tutulması ve dışa aktarılan rapor verilerinin erişim kapsamı servis tasarımında korunacaktır.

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

`DATABASE_URL` ana makine olarak `db` kullanır. URL'de özel karakter içeren parola yüzde kodlamasıyla yazılır. Compose, web sürecinden önce tek seferlik migrasyon servisini çalıştırır. Caddy DNS kayıtları kullanılabilir olduğunda TLS sertifikalarını alır. Oyun alt alan adı yalnızca salt okunur oyun varlığı birimine erişir ve web API'sine proxy uygulamaz. Oyun yükleme/yayın hattı ve sandbox iframe Faz 4'tedir. Better Auth oturum çerezleri web hostuna özeldir. Üretim Compose, `BETTER_AUTH_URL` değerini `WEB_HOST` üzerinden HTTPS olarak ayarlar. `BETTER_AUTH_SECRET` ayrı bir üretim sırrı olmalıdır. Üretim yedekleme ve geri yükleme denemesi Faz 7 kapsamında belgelenir.

## İlk yönetici ve oturum

İlk yönetici normal kayıt formu üzerinden oluşturulmaz. Ortamda `ADMIN_EMAIL`, `ADMIN_NAME` ve `ADMIN_PASSWORD` değişkenlerini doldurup yerelde `node --import tsx scripts/bootstrap-admin.ts` çalıştırın. VPS üzerinde aynı değerleri mevcut kabuk ortamından aktarın.

```sh
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml run --rm \
  -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PASSWORD migrate node --import tsx scripts/bootstrap-admin.ts
```

Giriş ekranı `/giris`, panel `/panel` ve hesap ayarları `/hesap` adresindedir. Yönetici `/panel/hesaplar` üzerinden hesap durumunu yönetir. Pasifleştirme DB oturumlarını siler ve denetim kaydı oluşturur. Better Auth oturumları sekiz saat geçerlidir. Üretimde `Secure`, `HttpOnly`, `SameSite=Lax` ve hosta özel çerez kullanılır. İstek origin'i sunucuda doğrulanır. Giriş denemeleri IP ve hesap bazında atomik PostgreSQL sayaçlarıyla sınırlandırılır. `TRUST_CADDY_PROXY` yalnızca web portunun kapalı olduğu ve Caddy'nin `X-Real-IP` başlığını değiştirdiği üretim yapılandırmasında kullanılır.

Parola belirleme sayfası `/baglanti`, aktivasyon ve sıfırlama tokenlarını tüketir. Token üretme servisi mevcut. Bağlantı talebi ve e-posta teslimi Faz 2 ile bağlanacaktır. Kaynak yetkisi, rol ve etkinliğe ek olarak başvuru sahibi, takımın aktif üyesi, hakediş sahibi veya jüri ataması gibi DB kayıtlarından hesaplanır. Sonraki mutasyon servisleri bu kontrolleri yazma işleminin içinde tekrar uygulamalıdır.

## Teknik seçimler

Drizzle SQL migrasyonlarının ve PostgreSQL kısıtlarının incelenebilmesini sağlar. Uygulama tabloları alanlara ayrılmıştır. Etkinlikle ilişkili anahtarlar kapsamı DB seviyesinde korur. İstek bağlamına, saate ve satır gruplarına bağlı kurallar servislerde uygulanacaktır. Next.js standalone çıktısı VPS üzerinde küçük bir web imajı sağlar. Geliştirme ve derleme komutları Webpack kullanır. Turbopack CSS işleyicisinin bu ortamda geçici port açması engellendi. Caddy web ve oyun için ayrı TLS origin'leri ve ayrı HTTP politikaları uygular.

[Drizzle migrasyon üretimi](https://orm.drizzle.team/docs/drizzle-kit-generate) · [Next.js standalone çıktısı](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)

Better Auth, Drizzle adaptörü ve Argon2id ile mevcut kimlik tablolarına bağlanır. Tema paleti yalnız izinli hex renkleri ve WCAG AA metin kontrastını kabul eder. Açık ve koyu mod işletim sistemi tercihini izler. Geçersiz veya eksik temada temel palet kullanılır.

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

Organizasyon araçları eğitim planı, QR/manuel yoklama, dengeli takım ön izlemesi ve yayını, yarışma teması ve süre uzatımı, duyuru, sponsor, bütçe, teslim, jüri ve sertifika ekranlarına bağlanır. HTML5 oynatıcı, ayrı oyun origin'ine güvenle yerleştirilmiş ve yayın kaydına bağlanmış giriş dosyalarını açar. Oyun paketi yükleme ve arşiv açma hattı henüz bağlı değildir.

## Açık kapsam

Canlı sunucu, gerçek SMTP, özel dosya deposu, virüs taraması ve yedekten geri dönüş ayrıca sınanmalıdır. Parola sıfırlama talebi ve otomatik belge yorumlama açık kalemlerdir.

## Oynanabilir arayüz önizlemesi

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
