# Tehdit analizi

## Korunan varlıklar

Öğrenci kimliği ve transkript, seçim ve jüri puanları, hakediş ve bütçe, oturumlar, yarışma teması (açıklanana kadar), yüklenen oyun dosyaları.

## Saldırgan modeli

Kayıtsız ziyaretçi, başka adayın verisini merak eden aday, puanını değiştirmek isteyen katılımcı, başka etkinliği yönetmeye çalışan organizatör, kötü niyetli oyun paketi yükleyen takım.

## Tehditler ve önlemler

| Tehdit (STRIDE) | Önlem | Kanıt |
|---|---|---|
| Parola tahmini (S) | Argon2id, IP ve hesap başına atomik sayaç, aynı hata iletisi | `tests/identity.test.ts` |
| Hesap var mı yoklaması (I) | Sıfırlama her durumda aynı yanıtı verir, iş yanıttan sonra yapılır | `organizer-tools.spec.ts` |
| Bağlantının tekrar kullanımı (S) | Token özeti saklanır, tek sorguda tüketilir, yeni istek eskisini iptal eder | Senaryo 05, `platform.test.ts` |
| Oturum çalma (S) | `HttpOnly`, `Secure`, `SameSite=Lax`, 8 saat, parola değişince oturumlar silinir | `tests/identity.test.ts` |
| Kimlik değiştirerek başkasının kaydına erişim, IDOR (I, E) | Sahiplik ve etkinlik veritabanından okunur, istemciden gelen role güvenilmez | Senaryo 06, 07, 12, 18 |
| Puan veya ödeme değiştirme (T) | Kesinleşen kayıt kilitlidir, düzeltme yeni sürüm ve gerekçe ister | Senaryo 14, 16, 17 |
| SQL enjeksiyonu (T) | Parametreli sorgu, tanımlayıcı birleştirme yok | Drizzle, `zod` |
| XSS (T, E) | React kaçışı, nonce'lu CSP, `unsafe-inline` betik yok, yalnızca `https` bağlantı | `platform.test.ts` |
| CSRF (S) | Uçlarda `Origin` denetimi, Server Action origin denetimi, `SameSite` | `organizer-tools.spec.ts` |
| Tıklama tuzağı (T) | `frame-ancestors 'none'` | `platform.test.ts` |
| SSRF (I) | Yalnızca `github.com` kullanıcı adı ayrıştırılır, istek sabit adrese gider, yönlendirme kapalıdır | `tests/github.test.ts` |
| Zararlı dosya (T, E) | Uzantı, MIME ve ilk baytlar, ClamAV, görselin yeniden kodlanması, özgün adın kullanılmaması | Senaryo 19 |
| ZIP yol kaçışı ve ZIP bombası (T, D) | Yol denetimi, 600 dosya, açılmış 80 MB sınırı, tür listesi | Senaryo 19, `platform.test.ts` |
| Oyunun oturumu okuması (I, E) | `sandbox` ile opak origin, çerezsiz imzalı adres, dış bağlantıya kapalı CSP | Senaryo 23, tarayıcı testi |
| Temanın erken sızması (I) | Tema açıklama anından önce sorguya girmez | Senaryo 11 |
| Yapay zekâ faturasının şişirilmesi (D) | Bütün site için günlük 1000 ve toplam 3000 istek sınırı, değişmeyen yanıtta kayıtlı puan | `tests/ai-scoring.test.ts` |
| Kaynak tüketme (D) | Gövde sınırı, işlem başına hız sınırı, etkinlik kotası | `tests/identity.test.ts`, `platform.test.ts` |
| İnkâr (R) | Yazan kişi, işlem, kayıt ve gerekçeyle denetim kaydı | Senaryo 17, `/denetim` |
| Tabloda formül çalıştırma (T) | CSV öneki kaçırılır, XLSX metin hücresi yazar | `csv.test.ts`, `platform.test.ts` |
| Yapay zekâyı metinle yönlendirme (T) | Aday metni veri olarak gider, şema dışı yanıt reddedilir, karar organizatördedir | `tests/ai-scoring.test.ts` |
| Bağımlılık açığı | Kilit dosyası, CI'da `npm audit` | `.github/workflows/kontrol.yml` |

## Kişisel veriler

| İlke | Uygulama |
|---|---|
| Aydınlatma | `/gizlilik` |
| Ayrı onay | Yapay zekâ ön puanlaması isteğe bağlıdır |
| Şifreleme | Öğrenci numarası ve e-posta içeriği AES-256-GCM, numara eşleştirmesi anahtarlı özet |
| Saklama süresi | Etkinlik bazında ayarlanır, süre dolunca iş otomatik siler veya anonimleştirir |
| Erişim hakkı | `/hesap` sayfasından JSON dökümü |
| Asgari veri | Doğrulama sayfası ad göstermez, demo yalnızca kurgu veri taşır |

## Kabul edilen riskler

- `style-src` içinde `'unsafe-inline'` kalır. Etkinlik renkleri satır içi stille verilir, değerler yalnızca denetlenmiş hex renklerdir.
- Oyun adresi 4–5 saat geçerlidir. Bu süre içinde adresi alan kişi yayınlanmamış oyunu açabilir, başka veriye ulaşamaz.
- Organizatör, etkinliğindeki kişisel verileri görür. Bu bilinçli bir yetkidir ve işlemleri kaydedilir.
- Ders demosunda hoca hesabının parolası giriş sayfasında yazar. Demo yalnızca kurgu veri taşır, yönetici hesabı ayrı parolayla korunur. Üretim ortamında bu hesap gösterilmez.
- İki adımlı doğrulama yoktur.
- E-posta sağlayıcısı iletiyi alıp yanıt vermeden kesilirse ileti ikinci kez gidebilir.
