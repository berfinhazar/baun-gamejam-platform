# Sunum ve demo

[Yapay zekâ ile ön puanlama ve hoca onayı](YAPAY-ZEKA.md)

[Transkript doğrulama, test sonuçları ve canlı değişiklik çalışması](TRANSKRIPT.md)

## Sunum sırası

1. [Canlı sitede](https://baungamejam.onrender.com) menüden Başvuru bağlantısını aç. Değerlendirme kutusunda etkinliğin ölçütlerini ve varsa bonusları incele.
2. Kişisel e-posta adresine doğrulama kodu iste. Gelen kutundaki kodu ikinci adıma yaz. Boş alanları kurgu verilerle doldur. Kimlik bilgileri kaldırılmış, GANO satırı metin olarak okunabilen bir PDF yükle. GANO ortak panelde görünür, yüklenen PDF saklanmaz.
3. Giriş ekranından Hoca girişi bağlantısına git veya `/hoca` adresini aç. Formda hazır gelen örnek hesapla giriş yap. Yerelde `TEACHER_PASSWORD` tanımlı değilse kullanıcı adı `hoca`, parola `DEMO_PASSWORD` değeridir. Etkinlikte **Sıralı listeyi aç ve seç** bağlantısına tıkla. Gerçek ortamda ilgili etkinlik için organizatör rolü gerekir. Başvuruyu incele, öğrencilik kanıtını ve puan gerekçelerini kontrol et. Kategori kontenjanlarını karşılaştır. Onay ve kesinleştirme ortak veriyi değiştirir, geri almak için [sıfırlama adımını](CANLI-YAYIN.md#5-teslimden-önce-sıfırlama) kullan.
4. Panelde istatistikleri filtrele, CSV indir veya yazdırma ekranından PDF kaydet. Diğer rolleri incelemek için çıkış yapıp giriş sayfasına dön.
5. Arşivdeki oyunları ayrı oyun adresinden aç.

## Ayrı demo kurulumu

Adım adım kurulum [CANLI-YAYIN.md](CANLI-YAYIN.md) belgesindedir.

- `render.yaml` web, statik oyun sitesi ve PostgreSQL tanımlar. Oluşan oyun adresi farklıysa web servisinde `GAMES_ORIGIN` değerini güncelle ve yeniden dağıt.
- `scripts/start-demo.mjs` migrasyonları ve sentetik verileri her sürümde bir kez uygular. Site uykudan uyanırken bu adım atlanır. Veritabanının adı `gamejam_demo` olmalıdır. `/api/health` veritabanına erişebildiğinde 200 döner.
- Yerel demo için ayrı bir boş `gamejam_demo` veritabanı oluştur. `DATABASE_URL` bu veritabanına yönelmelidir. `APP_ENV=test`, `DEMO_ACCESS=true`, rastgele bir `DEMO_PASSWORD` (12–128 karakter), `BETTER_AUTH_SECRET` ve `APP_DATA_KEY` tanımla. README’deki migrasyon, seed ve yerel sunucu komutlarını çalıştır.
- Tek tıkla giriş yalnızca başvuru sahibi, katılımcı, eğitmen, asistan ve jüri rollerini açar. Organizatör ve yönetici parola ister. Gerçek öğrenci verisi veya üretim anahtarı kullanma. Yalnızca doğrulama için ayrı bir SMTP hesabı kullan. Sunumdan sonra demoyu kapat. Üretimde ayrı bir veritabanı ve `APP_ENV=production` kullan.

## Kontrol kapsamı

`npm run typecheck`, `npm run lint`, `npm test` ve `npm run build` ile kaynakları denetle. Çalışan test sunucusunda `E2E_BASE_URL=http://127.0.0.1:3318 node --env-file=.env node_modules/@playwright/test/cli.js test --workers=2 --timeout=300000` ile tarayıcı kontrollerini çalıştır.

Rol taraması bağlantıları ve görünür kontrolleri inceler. Veri değiştiren her işlemi çalıştırmaz. Demo başvurusu ayrıca tarayıcıdan gönderildi ve organizatör panelinde görüldü. GitHub profil bilgisi, asil ve yedek listesinin kesinleştirilmesi, kontenjan açıldığında davet, sosyal duvar, yaratıcı girdiler, moderasyon ve istatistikler önceki denetimden sonra eklendi. Canlı sitede denenenler [test raporundadır](TEST-RAPORU.md#canlı-site). Dosya taraması denenmedi.

## Başvuru incelemesi

Üretimde tek kullanımlık kod üniversite e-postasına gönderilir ve 15 dakika geçerlidir. Ayrı ders ortamında kişisel adres kullanılabilir. Adresin kendisi yerine etkinliğe özgü takma kimlik saklanır. Bu kod, adres kontrolü içindir. Öğrencilik kanıtı için organizatörün güncel transkripti ayrıca incelemesi gerekir.

Form gönderiminden sonra yerel sınıflandırıcı motivasyon, deneyim ve araç yanıtlarını inceler. Türkçe kurgu cümleler üzerinde karakter üçlülerinin kosinüs benzerliğiyle en yakın örneği bulur. Belirsiz eşleşmelerde çıkarım yapmaz. Metinleri doğrulamak için kaynak yanıtları açın. Yanlış ve eksik eşleşmeler mümkündür. Modelin başarımı gerçek öğrenci verileriyle ölçülmedi. Belge gerçekliğini veya öğrenci statüsünü doğrulamaz. İsteğe bağlı `LOCAL_REVIEW_AI=true` seçeneği aynı makinedeki Ollama modelini alıntı çıkarmak için kullanır. Bu seçenek kapalıyken harici model gerekmez.

Ön inceleme sırası sayfadaki sınıflandırılamayan yanıt sayısına göre belirlenir. Resmî liste tüm kategorileri kapsar. Organizatörlerin ağırlıklı puanlarının ortalamasına etkinlikte tanımlı bonuslar eklenir. Demo ölçütleri motivasyon %35, deneyim ve portfolyo %30, teknik hazırlık %20, GANO %15 şeklindedir. İkinci ve üçüncü sınıfa 5, önceki ret kaydına 3 puan eklenir. Geçerli doğrulaması veya puanı olmayan adaylar kesinleştirmeyi durdurur. Kontenjanın dışındaki uygun adaylar yedek olur. Davet süresi ve yedek çağrısı için e-posta işçisi çalışmalıdır.

## Tarayıcı testi

Yerel web ve oyun sunucuları açıkken `LOCAL_DEMO_TEST=true npm run test:e2e -- tests/e2e/teacher.spec.ts --workers=1` ile iki oyun ve başvuru akışı sınanır. Bu komut yerel demo veritabanına bir kurgu başvuru ekler. Seçimi kesinleştirmez.

## Ders ortamında e-posta doğrulaması

Sunucunun gizli ortam değişkenlerinde `COURSE_SMTP_FROM` onaylı göndericiyi, `COURSE_SMTP_URL` ise SMTP bağlantısını belirtir. URL biçimi README'deki SMTP ayarıyla aynıdır. SMTP yerine `BREVO_API_KEY` tanımlanırsa iletiler HTTPS ile gider. Sunucuyu yeniden başlat. Kod gönderimi sağlayıcı iletiyi kabul ettiğinde başarılı sayılır. Kod ekranda gösterilmez. Kişisel adresin doğrulanması öğrenci statüsünü kanıtlamaz.

Başvuru alındı, kabul ve sonuç iletilerini web süreci içindeki kuyruk işçisi gönderir. Formdan başvuran kişinin adresi şifreli saklanır ve yalnızca gönderim anında açılır. Kurgu adayların kutusu olmadığından iletileri `COURSE_MAIL_INBOX` adresine, ilk satırda adayın adıyla gider. Bu değer yoksa gönderilmiş sayılmaz. Demo ziyaretçilerinin yazdığı duyurular e-postayla gönderilmez.

Tarayıcı testinde dışarıya ileti aktarmayan, yerel bir Mailpit sunucusu kullan. Sadece test için `COURSE_SMTP_URL` değerini bu sunucunun TLS etkin SMTP portuna yönlendir. Test sürecinde `MAILPIT_URL=http://127.0.0.1:8025` ayarla. Test, rastgele bir .test alıcısına gelen kodu yerel posta kutusundan okur.

### macOS üzerinde Gmail

İki adımlı doğrulamayı açıp Google hesabında uygulama şifresi oluştur. Proje dizininde `node scripts/connect-gmail.mjs` çalıştır. Gizli giriş penceresindeki uygulama şifresi Gmail ile doğrulanınca bağlantı ayarları proje dışında, yalnızca kullanıcı tarafından okunabilir düz metin dosyasında saklanır. Yeni bir bağlantı önceki ayarları değiştirir. Yerel sunucuyu başlatırken Node'a `--env-file="$HOME/Library/Application Support/BAUN-GameJam/course.env"` ekle. Erişimi kaldırmak için Google hesabından uygulama şifresini iptal et.
