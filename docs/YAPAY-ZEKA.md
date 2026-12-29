# Yapay zekâ ile ön puanlama ve hoca onayı

## Akış

1. Aday formda ön puanlamaya isteğe bağlı onay verir. Onay zamanı `applications.ai_consent_at` alanında durur.
2. Başvuru kaydedilince puanlama kendiliğinden başlar, aday sonucu beklemez. İşler `ai_assessments` tablosuna yazılır, dörder başvuru paralel puanlanır. Sunucu dakikada bir tarama yapar: yeni ölçüt sürümünü, yarım kalan ve başarısız işleri tamamlar. Başarısız başvuru on dakika arayla en çok beş kez denenir. Anahtar ve bakiye hatalarında bu sınır uygulanmaz.
3. Liste kategori bazında iyiden kötüye sıralanır. Hoca kendi puanını kaydettiyse o adayda yapay zekâ önerisinin yerine hocanın puanı kullanılır. Sınıf ve geçmiş ret bonusları iki durumda da eklenir.
4. Hoca adayları işaretler, gerekçe yazar ve onaylar. Karar, davet, denetim kaydı ve kabul e-postası tek transaction içinde yazılır. Bir aday uygun değilse hiçbir karar kaydedilmez.
5. E-postayı `src/worker/email.ts` gönderir. Durum listede görünür. Kalıcı olarak başarısız gönderim aynı ekrandan yeniden sıraya alınır.

Model hiçbir durumda kabul, ret veya e-posta işlemi yapamaz. Puanlama kodu yalnızca `ai_assessments`, `ai_assessment_scores` ve denetim kaydı tablolarına yazar.

## OpenAI'ye giden ve gitmeyen veri

| Gider | Gitmez |
|---|---|
| Motivasyon, deneyim ve araç yanıtları (maskelenmiş, en fazla 3000 karakter) | Ad, öğrenci numarası, e-posta, telefon |
| GANO ve başvuru kategorisi | Transkript dosyası ve metni |
| Adayın sahip olduğu en yeni 10 açık GitHub deposunun adı, açıklaması, dili, yıldızı ve son güncelleme ayı | GitHub kullanıcı adı ve bağlantısı, portfolyo bağlantısı, bölüm, sınıf |

- `privacy.ts` yanıtların içindeki adayın adını, bağlantıları, e-posta ve telefon biçimlerini siler. Aday başka birinin adını ya da farklı bir kişisel bilgiyi serbest metne yazarsa bu bilgi maskelenmez. Form bu yüzden uyarı gösterir.
- İstek `store: false` ile yapılır. OpenAI belgelerine göre API verisi varsayılan olarak eğitimde kullanılmaz, kötüye kullanım kayıtları 30 güne kadar saklanabilir ([veri denetimleri](https://developers.openai.com/api/docs/guides/your-data)).
- Onay vermeyen adayın verisi gönderilmez. Listede "elle puanla" notuyla görünür.
- Gerçek öğrencilerle kullanmadan önce yurt dışına aktarım ve aydınlatma metni üniversitenin KVKK sorumlusuyla netleştirilmelidir.

## Güvenlik kararları

- Aday metni talimat değil veri olarak gönderilir. Modele seslenen metin listede uyarı olarak görünür. Bu önlem riski azaltır, sıfırlamaz. Son karar bu yüzden hocadadır.
- Yanıt şemaya zorlanır. Ağırlıklı toplam sunucuda hesaplanır. Aralık dışındaki puan reddedilir. Başvuruda birebir geçmeyen alıntı gösterilmez.
- Anahtar yalnızca sunucudaki `OPENAI_API_KEY` değişkenindedir. Hata iletileri kullanıcıya veya loga aktarılmaz, yalnızca hata türü saklanır.
- `AI_DAILY_LIMIT` (1000) bir gündeki, `AI_TOTAL_LIMIT` (3000) toplam OpenAI isteğini sınırlar. Her istek, yeniden denemeler dahil, gönderilmeden önce `ai_usage` tablosunda sayılır. Demo hoca hesabı herkese açık olduğundan sınır etkinliğe değil bütün siteye uygulanır ve kayıt silerek aşılamaz.
- Yanıtlar, model ve ölçütler değişmediyse kayıtlı puan kullanılır. Yalnızca ağırlık değişirse toplam sunucuda yeniden hesaplanır, OpenAI'ye istek gitmez.
- OpenAI kesilirse başvurular "puanlanamadı" olarak kalır ve elle puanlama çalışmaya devam eder. GitHub okunamazsa modele bunu eksi puan nedeni yapmaması söylenir.
- Aday başvurusunu yenilerse veya hoca GANO değerini düzeltirse eski öneri silinir ve aday yeniden puanlanır.

## Ayarlar ve maliyet

Bütçe nedeniyle varsayılan model `gpt-6-luna`, orta düşünme düzeyidir. 28 Aralık 2026 fiyatı 1 milyon token için 0,10 dolar girdi, 0,50 dolar çıktıdır ([model sayfası](https://developers.openai.com/api/docs/models/gpt-6-luna)). Kalite yetmezse `OPENAI_MODEL=gpt-6.2-sol` yirmi kat pahalı, daha güçlü seçenektir. `GITHUB_TOKEN` izin gerektirmez, onsuz GitHub saatte 60 isteğe izin verir.

## Test kapsamı ve sınırlar

`tests/ai-scoring.test.ts` maskelemeyi, onaysız adayı, sıralamayı, yetkisiz erişimi, toplu onayın bütünlüğünü, bakiye hatasını ve GitHub kesintisini sahte OpenAI yanıtlarıyla sınar. Gerçek modelin kalitesi `OPENAI_API_KEY=... npm run ai:evaluate` ile ölçülür: güçlü, orta ve zayıf kurgu adayların sırasını, talimat içeren metni, uzun ama boş metni ve iki çalıştırma arasındaki farkı denetler. Bu ölçüm henüz çalıştırılmadı. Canlı sitede 70 kurgu başvurunun tamamı gerçek modelle puanlandı, ama bu bir isabet ölçümü değildir. Portfolyo bağlantıları otomatik açılmaz, hoca inceler. Transkriptten yalnızca GANO okunur, ders notları değerlendirilmez.
