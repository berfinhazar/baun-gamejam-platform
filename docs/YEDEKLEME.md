# Yedekleme ve geri yükleme

## Yedek alma

```sh
DATABASE_URL=postgresql://... BACKUP_DIR=/yedek scripts/backup.sh
```

Betik `pg_dump` ile sıkıştırılmış yedek alır, aynı sunucuda geçici bir veritabanına geri yükler, her tablonun satır sayısını karşılaştırır ve geçici veritabanını siler. Dosya yalnızca sahibine açıktır. Kullanıcının veritabanı oluşturma yetkisi gerekir. `pg_dump` sürümü sunucudan eski olmamalıdır.

Deneme, 28 Aralık 2026, yerel kurgu veritabanı: 106 tablo, 368 KB, yedek ve doğrulama toplam 1,4 saniye, fark yok.

VPS üzerinde her gece çalıştırmak için:

```cron
15 3 * * * cd /opt/gamejam && DATABASE_URL=... BACKUP_DIR=/yedek ./scripts/backup.sh >> /var/log/gamejam-yedek.log 2>&1
```

## Geri yükleme

1. Web ve e-posta işçisini durdur.
2. Boş bir veritabanı oluştur: `createdb gamejam_yeni`
3. `pg_restore --no-owner --exit-on-error --dbname=gamejam_yeni yedek/gamejam-....dump`
4. `DATABASE_URL` değerini yeni veritabanına çevir, servisleri başlat, `/api/health` yanıtını denetle.
5. Eski veritabanını, yeni sistem doğrulanana kadar silme.

## Yedeğe girmeyenler

- **Yüklenen dosyalar** S3 deposundadır. Depoda sürümleme açılmalı veya ayrı bir kopya alınmalıdır.
- **`APP_DATA_KEY`** olmadan öğrenci numaraları ve kuyruktaki e-postalar çözülemez. Anahtarı yedekten ayrı bir yerde sakla.
- Saklama süresi dolan veri eski yedeklerde kalabilir. Yedekleri de saklama süresine göre sil.

Render'ın ücretsiz veritabanı otomatik yedek vermez. Dış bağlantı adresiyle betik kendi bilgisayarından çalıştırılabilir. Bu yol denenmedi.
