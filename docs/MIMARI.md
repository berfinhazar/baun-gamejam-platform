# Mimari ve teknik gerekçe

## Genel görünüm

```mermaid
flowchart LR
    T[Tarayıcı] -->|HTTPS| P[proxy.ts<br/>nonce ve CSP]
    P --> S[Sunucu bileşenleri<br/>src/app]
    T -->|form| A[Server Action ve route<br/>origin, oturum, zod]
    S --> M[Modüller<br/>src/modules]
    A --> M
    M -->|transaction ve satır kilidi| D[(PostgreSQL)]
    M --> F[(Özel S3 deposu)]
    M --> C[ClamAV]
    W[E-posta işçisi ve zamanlayıcı] --> D
    W --> E[SMTP veya Brevo]
    M -.->|onaylı ve maskeli metin| O[OpenAI]
    T -->|sandbox iframe| G[Oyun dosyaları<br/>opak origin]
```

Uygulama tek süreçte dağıtılan modüler bir yapıdır. Sayfalar yalnızca okur ve gösterir. Yazma kuralları `src/modules` altındadır, böylece aynı kural form, işçi ve testten aynı yolla çalışır.

| Modül | Sorumluluk |
|---|---|
| `identity` | Oturum, parola, tek kullanımlık bağlantı, yetki kuralı (`policy.ts`), hız sınırı, güvenlik başlıkları |
| `events` | Etkinlik, tema sürümü, kopyalama, arşiv, para ve saat dilimi dönüşümü |
| `admissions` | Başvuru, ölçüt, puan, yapay zekâ önerisi, kabul, davet, yedek liste |
| `training` | Eğitim, eğitmen, tarife, hakediş, devam, materyal, soru |
| `teams`, `jam`, `community` | Takım, yaratıcı girdi, teslim, oyun paketi, jüri, oylama, destek, sosyal duvar |
| `notifications`, `delivery` | Duyuru, şablon, hatırlatma, e-posta kuyruğu, dosya deposu, PDF |
| `operations`, `certificates`, `privacy` | Bütçe, sponsor, envanter, salon, rapor, denetim kaydı, belge, veri saklama ve dışa aktarma |

## Neden bu teknolojiler

| Seçim | Gerekçe | Vazgeçilen |
|---|---|---|
| Next.js ve TypeScript | Arayüz ile sunucu kuralı aynı tür sistemini kullanır. Sunucu bileşenleri gizli alanı tarayıcıya göndermeden süzer. | Ayrı API ve SPA. İki dağıtım ve tekrarlanan doğrulama getirirdi. |
| PostgreSQL | Kontenjan, tek oy ve tek yoklama gibi kurallar kısıt ve satır kilidi ister. | Belge veritabanı. Etkinlik kapsamı yabancı anahtarla korunamazdı. |
| Drizzle | SQL migrasyonları okunur ve incelenir, sorgular parametrelidir. | Migrasyonu gizleyen ağır ORM. |
| Better Auth ve Argon2id | Oturum veritabanındadır, hesap kapatılınca hemen iptal olur. | JWT. Süresi dolana kadar geri alınamaz. |
| Outbox tablosu | Kabul kararı ile e-posta aynı işlemde yazılır. Posta sunucusu kapalıysa karar kaybolmaz. | İstek içinde doğrudan gönderim. |

## Veri modeli

106 tablonun tamamı [ER diyagramındadır](ER.md). Temel kararlar:

- Etkinliğe bağlı her tabloda `event_id` vardır. Bileşik yabancı anahtarlar (`event_id`, `id`) başka etkinliğin kaydını bağlamayı veritabanı düzeyinde engeller.
- Kural değişince eski sonuç değişmesin diye tema, form, seçim ölçütü, jüri ölçütü, e-posta şablonu ve belge şablonu sürümlenir.
- Hakediş, onay anındaki süreyi, tarifeyi ve tutarı kendi satırında saklar. Para kuruş cinsinden `bigint` tutulur.
- Zamanlar UTC saklanır, etkinliğin saat diliminde gösterilir.

## Koda gömülmeyen kurallar

Tarihler, kategori ve kontenjan, başvuru soruları, seçim ölçütü ve bonuslar, davet süresi, devam eşiği, takım sayısı ve dağılımı, yaratıcı girdi sayısı, jüri ölçütü ve ağırlığı, tarife, para birimi, renkler, görseller, yazı tipi, sayfa bölümlerinin sırası, hatırlatma süresi, e-posta metni, saklama süresi ve depolama kotası panelden değişir.

## Eş zamanlılık

| Durum | Koruma |
|---|---|
| Son kontenjana iki kabul | `lockOrganizer` etkinlik satırını kilitler, sayım kilidin içinde yapılır |
| Aynı öğrencinin iki başvurusu | `(event_id, student_id)` tekillik kısıtı |
| Aynı QR'ın iki kez okutulması, çift oy | Tekillik kısıtı ve `ON CONFLICT DO NOTHING` |
| İki e-posta işçisi | `FOR UPDATE SKIP LOCKED` ve süreli sahiplenme |
| İki zamanlayıcı | `pg_try_advisory_xact_lock` ve `dedupe_key` |
| Stok ve salon aşımı | Etkinlik kilidi içinde yeniden sayım |
| Depolama kotası | Koşullu tek `UPDATE`, dosya kaydıyla aynı işlem |

Bu durumların testleri gerçek PostgreSQL üzerinde birden çok bağlantıyla çalışır ([test raporu](TEST-RAPORU.md)).
