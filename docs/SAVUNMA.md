# Savunma çalışma notu

Kodu aç, her maddeyi kendi cümlelerinle anlat. Yönergede bu bölüm 10 puandır ve 4 puanı canlı değişikliktir.

## Mimari (2 puan)

Tek uygulama, modüllere ayrılmış. `src/app` ekranı gösterir, `src/modules` kuralı uygular, `src/db` veriyi tanımlar. Örnek olarak bir kabulün yolunu izle:

1. Organizatör formu gönderir, `admissions/actions.ts` oturumu ve girdiyi denetler.
2. `lockOrganizer` etkinlik satırını kilitler ve yetkiyi veritabanından okur.
3. Kontenjan kilidin içinde sayılır, karar ve e-posta aynı transaction'da yazılır.
4. `delivery/outbox.ts` iletiyi sonra gönderir. Posta sunucusu kapalıysa karar kaybolmaz.

**Neden mikroservis değil?** Kontenjan ve hakediş tek transaction ister. Tek uygulama bunu basit ve güvenli yapar.

## Veri modeli (2 puan)

- Her tabloda `event_id` vardır. Bileşik yabancı anahtar, bir etkinliğin takımına başka etkinliğin üyesini bağlamayı engeller.
- Yinelenen başvuru, oy ve yoklamayı tekillik kısıtı durdurur. Koddaki denetim atlansa bile veritabanı reddeder.
- Onaylı hakediş tarifeyi kendi satırında saklar. Tarife değişince eski onay değişmez.
- Arşiv, yayın anının JSON kopyasıdır. Medya ise anlık okunur, böylece sonradan gizlenen fotoğraf arşivden de düşer.

## Güvenlik (2 puan)

- **Parola**: Argon2id. **Oturum**: veritabanında, `HttpOnly` çerez, hemen iptal edilebilir.
- **IDOR**: adresteki kimliğe güvenilmez, sahiplik veritabanından okunur. Yetkisiz kayıt 404 döner.
- **XSS**: React kaçışı ve nonce'lu CSP. **CSRF**: origin denetimi ve `SameSite`.
- **Oyunlar**: `sandbox` çerçevesinde, çerezi ve oturumu göremez.
- **Kişisel veri**: öğrenci numarası AES-256-GCM ile şifreli, saklama süresi dolunca silinir.

Göster: başka hesapla bir transkript adresini aç, 404 döndüğünü göster.

## Canlı değişiklik provası (4 puan)

Her birini ayrı dalda dene, `npm run typecheck` ve ilgili testi çalıştır.

| İstek | Başlangıç noktası | Test |
|---|---|---|
| Etkinlik sayfasına yeni bölüm ekle | `events/sections.ts`, `etkinlik/[slug]/page.tsx` | `showcase.test.ts` |
| Arşive yeni bir sayı ekle | `archiveEvent` içindeki `stats`, sayfadaki `snapshot` şeması | `showcase.test.ts` |
| Yaratıcı cümlenin en fazla uzunluğunu değiştir | `community/rules.ts` içindeki `validators` | `community.test.ts` |
| Oyun paketine yeni dosya türü izni ver | `jam/package.ts` | `platform.test.ts`, senaryo 19 |
| Yeni sütun ekle | `src/db/schema`, sonra `npm run db:generate -- --name=ad` ve `npm run db:diagram` | `database.test.ts` |

Hata düzeltme sırası: hatayı gösteren testi yaz, başarısız olduğunu gör, düzelt, yeniden çalıştır.

## Sorulabilecekler

- **Yapay zekâ kararı mı veriyor?** Hayır. Yalnızca izin veren adayın maskelenmiş metnine öneri puan verir. Hoca onaylamadan kabul ve e-posta oluşmaz.
- **İki organizatör aynı anda kabul ederse?** İkinci istek kilidi bekler, dolu kontenjanı görür ve reddedilir (senaryo 02).
- **Neyi denemediniz?** [Bilinen sınırlar](GEREKSINIM-DURUMU.md#bilinen-sınırlar) listesini açıkça söyle.
