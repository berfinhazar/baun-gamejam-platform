# BAÜN Oyun Geliştirme Kampı ve Game Jam

Faz 1A, Next.js App Router iskeletini, PostgreSQL veri modelini ve geliştirme/test/dağıtım yapılandırmasını içerir. PDF 21, 25 ve 27 için veri modeli, migrasyon, seed, test ve dağıtım temeli sağlar. 01–20'nin veri modeli bu aşamadadır. Kimlik doğrulama, erişim politikaları, tema bileşenleri ve iş akışları sonraki fazlarda çalışır hale gelecektir.

- [Faz 0 kararları](FAZ-0.md)
- [Tüm uygulama tablolarının ER diyagramı](docs/ER.md)
- [SQL migrasyonları](drizzle)
- [Şema modülleri](src/db/schema)
- [Sentetik seed](src/db/seed.ts)

## Geliştirme

Node.js 22.12+ ve Docker Compose v2 kullanın. Geliştirme veritabanı yalnızca loopback adresinde yayımlanır.

```sh
cp .env.example .env
npm ci
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait
npm run db:migrate
npm run db:seed
npm run dev
```

Uygulama yerelde http://localhost:3000 adresinde açılır. Seed sentetik rol profilleri, üç örnek etkinliğin tarih ve tema kayıtlarını, form ve takım kurallarını oluşturur. Tarihler ilk çalıştırma anına göre belirlenir. Tekrarlanan seed mevcut kayıtları korur. Demo profillerinin giriş bilgileri Faz 1B kapsamındadır. Seed çalıştırıcısı yalnızca `APP_ENV=development` veya `APP_ENV=test` kabul eder. Demo seed için ayrı geliştirme ya da test veritabanı kullanın.

## Şema değişiklikleri ve test

```sh
npm run db:generate -- --name=degisiklik_adi
npm run db:diagram
npm run typecheck
npm test
npm run build
```

Migrasyon PostgreSQL üzerinde uygulanır. Vitest, her çalıştırmada ayrı bir PGlite PostgreSQL örneği açar ve aynı migrasyonu uygular. Şema, ER, seed idempotency, kota sınırı, etkinlik kapsamı, takım ön izlemesi ve başvuru benzersizliği bu aşamada kontrol edilir. Eş zamanlı kabul, tarih kontrollü teslim ve kotalı işlemler kendi servis fazlarında gerçek PostgreSQL bağlantılarıyla test edilir. DB zamanlarının UTC saklanması, dinamik değerlerin sürümlü konfigürasyonda tutulması ve dışa aktarılan rapor verilerinin erişim kapsamı servis tasarımında korunacaktır.

## VPS kurulumu

Hetzner veya DigitalOcean VPS üzerinde Docker Engine ve Compose kullanın. Web ve oyun alt alan adlarının A/AAAA kayıtlarını sunucuya yönlendirin. IPv6 kaydı kullanılıyorsa VPS IPv6 üzerinden ulaşılabilir olmalıdır. Dışarıya 80/TCP, 443/TCP ve HTTP/3 için 443/UDP açın. Üretim veritabanı Compose ağı içinde kalır. Geliştirme ve üretim Compose projeleri kendi ağ ve veri birimlerini kullanır.

```sh
cp .env.production.example .env.production
chmod 600 .env.production
# .env.production içinde iki ayrı host ve üretime özel DB kimlik bilgilerini tanımlayın.
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml up -d --build
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml ps
```

`DATABASE_URL` ana makine olarak `db` kullanır. URL'de özel karakter içeren parola yüzde kodlamasıyla yazılır. Compose, web sürecinden önce tek seferlik migrasyon servisini çalıştırır. Caddy DNS kayıtları kullanılabilir olduğunda TLS sertifikalarını alır. Oyun alt alan adı yalnızca salt okunur oyun varlığı birimine erişir ve web API'sine proxy uygulamaz. Oyun yükleme/yayın hattı ve sandbox iframe Faz 4'tedir. Faz 1B oturum çerezleri web hostuna özel olarak ayarlanacaktır. Üretim yedekleme ve geri yükleme denemesi Faz 7 kapsamında belgelenir.

## Teknik seçimler

Drizzle SQL migrasyonlarının ve PostgreSQL kısıtlarının incelenebilmesini sağlar. Uygulama tabloları alanlara ayrılmıştır. Etkinlikle ilişkili anahtarlar kapsamı DB seviyesinde korur. İstek bağlamına, saate ve satır gruplarına bağlı kurallar servislerde uygulanacaktır. Next.js standalone çıktısı VPS üzerinde küçük bir web imajı sağlar. Caddy web ve oyun için ayrı TLS origin'leri ve ayrı HTTP politikaları uygular.

[Drizzle migrasyon üretimi](https://orm.drizzle.team/docs/drizzle-kit-generate) · [Next.js standalone çıktısı](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
