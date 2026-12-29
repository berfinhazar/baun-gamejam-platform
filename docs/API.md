# Uç noktalar

Uygulama yazma işlemlerini Next.js Server Action ile, dosya ve oturum işlemlerini HTTP uçlarıyla yapar. Genel kullanıma açık bir REST API yoktur.

## HTTP uçları

| Uç | Kim | Yanıt |
|---|---|---|
| `GET /api/health` | Herkes | Veritabanı erişilebilirse 200, değilse 503 |
| `POST /api/auth/sign-in/email` | Herkes, 10 deneme / 15 dk / hesap | 204 ve oturum çerezi, 401, 429 |
| `POST /api/auth/sign-out`, `/revoke-other-sessions`, `/change-password`, `/update-user` | Oturum sahibi | İşlem sonucu veya 401. Çıkış ve parola değişikliği 204 döner |
| `POST /api/auth/forgot-password` | Herkes, e-posta başına 3 istek | Hesap olsa da olmasa da aynı 204 yanıtı |
| `POST /api/auth/complete-password` | Tek kullanımlık bağlantı sahibi | Kullanılmış veya süresi geçmiş bağlantı reddedilir |
| `POST /api/auth/account-status` | Yönetici | Hesabı açar veya kapatır |
| `GET /api/transkript/[başvuru]` | Etkinliğin organizatörü | 60 saniyelik imzalı adrese 303 |
| `GET /api/dosya/[dosya]` | Dosyanın kapsamına göre | Dosya veya 404 |
| `POST /api/takim/[takım]/teslim` | Etkin takım üyesi | 201 ve sürüm numarası |
| `GET /oyun-dosyasi/[teslim]/[imza]/…` | İmzalı adres sahibi | Yalıtılmış oyun dosyası |
| `GET /api/sertifika/[belge]` | Belge sahibi | PDF |
| `GET /api/rapor/[etkinlik]?bicim=xlsx\|pdf` | Organizatör | CSV, XLSX veya PDF |
| `GET /api/adaylar/[etkinlik]` | Organizatör | Aday sıralaması CSV, UTF-8 |
| `GET /api/verilerim` | Oturum sahibi | Kendi verisi, JSON |

Yetkisiz kaynakta 403 yerine çoğunlukla 404 döner. Böylece kaydın var olup olmadığı anlaşılmaz.

## Server Action grupları

| Dosya | İşlemler |
|---|---|
| `admissions/actions.ts` | Kod isteme, başvuru, belge incelemesi, karar, davet yanıtı |
| `admissions/selection.ts`, `ai-actions.ts` | Ölçüt, puan, liste kesinleştirme, yapay zekâ önerisi, toplu karar |
| `events/actions.ts` | Etkinlik kaydı, içerik, kopyalama, arşiv |
| `operations/actions.ts` | Eğitim planı, yarışma, rol, bütçe, sponsor, yoklama, takım dağıtımı, kaynaklar |
| `training/actions.ts`, `training/classroom.ts` | Atama, süre, tarife, hakediş, materyal, soru, geri bildirim |
| `teams/actions.ts`, `jam/*.ts`, `community/*.ts` | Üye değişikliği, görev, destek, yayın, oy, jüri, duvar, yaratıcı girdi |
| `notifications/actions.ts`, `certificates/actions.ts`, `privacy/actions.ts` | Duyuru, şablon, hatırlatma, belge, saklama süresi |

Her işlem aynı sırayı izler: oturum, `zod` ile girdi denetimi, transaction içinde yetki ve durum denetimi, yazma, denetim kaydı. Beklenen hatalar `DomainError` ile Türkçe açıklama olarak döner. Diğer hatalarda ayrıntı kullanıcıya gösterilmez.
