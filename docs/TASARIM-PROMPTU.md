# BAÜN Game Jam Platformu · Uygulama ve tasarım promptu

Aşağıdaki talimatları, dönem projesi yönergesi ve mevcut proje deposuyla birlikte kullan.

> Bu belge projenin başındaki tasarım isteğidir. Sonradan mor yerine gece mavisi ve altın renkler seçildi.

## Rol ve amaç

Kıdemli full-stack geliştirici, yaratıcı ön yüz tasarımcısı ve test mühendisi olarak çalış. Balıkesir Üniversitesi İleri İnternet Programlama dönem projesi için başvurudan arşive kadar çalışan, rol bazlı ve tekrar kullanılabilir bir **Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu** teslim et. Üniversitenin PDF yönergesi kabul kaynağıdır. Metindeki 01–27 numaralı maddeler ve 24 kritik test teslim takibini belirler. Kod yazmadan önce mevcut implementasyonu bu maddelerle karşılaştır ve her satır için tamamlanan akışı, eksik parçayı ve doğrulayan testi kaydet. Mevcut çalışan kodu koru. Örnek içerik gerekiyorsa açıkça sentetik seed kullan.

## Sanat yönetimi ve etkileşim

Active Theory’nin kaydırma ilerlemesine bağlı deneyimlerinden ve Lusion Spaace’in derinlik, hareket ve proje sunumundan ilham al. Özgün BAÜN kimliğini oluştur. Hazır logoları, varlıkları, metinleri, sahneleri ve arayüz düzenlerini kopyalama.

- **Yön** Karanlık bir oyun dünyası, mor ışık, az miktarda sıcak kehribar, katmanlı izometrik geometri. Kalın başlık, okunabilir sistem yazısı ve kısa monospaced teknik etiketler. Ekranı dolduran sahne, içerik için güvenli kontrast katmanı, tek ana çağrı. Özgün ve yerel olarak sıkıştırılmış WebP/AVIF görseller kullan.
- **Açılış** İlk ekran etkinlik başlığı, gerçek konum ve tarih, etkinlik veya başvuru butonu ve bir sonraki bölüme giden görünür kaydırma bağlantısı içersin. Açık başvuruda başvuruya git. Kapalı başvuruda bilgi göster. Yapay geri sayım kurma. Durumlar DB aşamalarından türesin.
- **Scroll sahnesi** İlk sahneyi kısa süre sticky tut. Tekerlek, klavye ve dokunmatik doğal kaydırmayı sürdürsün. İlerleme 0–1 aralığından arka plan hareketi, ölçek, ışık ve başlık katmanlarına çevrilsin. Sahne ilerledikçe kullanıcı kamp, takım, yarışma, oyunlar ve arşive geçsin. Tek uzun scroll kilidi ve ekrandan çıkışı engelleyen animasyon kullanma. Hareket kapalıyken aynı bilgi ve bağlantılar normal akışta kalsın.
- **Oyun vitrini** Kartları yalnızca yayımlanmış gerçek teslimlerden üret. Masaüstünde imleç yönünde sınırlı görsel parallax, klavyede görünür odak, dokunmatikte yatay swipe ve doğal kaydırma sağla. Yatay şerit ekran taşması yaratmasın. Boş liste için dürüst durum ve arşiv bağlantısı göster. Oyun ayrıntısında oynanış, erişilebilir kapak, ekran görüntüleri, video, teknoloji, ekip, indirme veya izole oynatıcı bulunur.
- **İç sayfalar** Başvuru ve yoklamayı mobil öncelikli, sade, hızlı ve klavyeden kullanılabilir yap. Panellerde açık/koyu tema, rol bazlı navigasyon, filtreler, sayfalama, okunaklı tablo/grafikler, açıklayıcı boş/hata/başarı/yüklenme durumları ve kritik işlem onayı uygula. Arşiv geçmiş etkinliğin dondurulmuş temasını gösterir.
- **Hareket disiplini** CSS sticky ve `requestAnimationFrame` ilk tercih. Ağır sahne gerekiyorsa Three.js/React Three Fiber ve gerektiğinde GSAP ScrollTrigger’ı dinamik yükle. Kamera, materyal ve geçişleri küçük bağımsız bileşenlerde tut. Bir saat döngüsü ve sınırlı cihaz piksel oranı kullan. `prefers-reduced-motion`, dokunmatik cihaz ve düşük güç için sabit alternatif sağla. Okunur içerik canvas dışında sunulsun. Örnek sitelere ait font, görsel ve üçüncü taraf script gereksinimi oluşturma.

## Başvuru, kayıt ve seçim deneyimi

- **Yeni aday** Ana gezinmede “Başvuru” ve giriş ekranında “Kampa başvurmak istiyorum” bağlantısı olsun. Açık dönem varsa bağlantı gerçek etkinliğin formuna gitsin. Kapalı dönemde bir sonraki adımı göster. Öğrenci hesabı, kabul edilen adaya güvenli aktivasyon davetiyle oluşturulur. Görevli ekip ve daha önce davetle hesabını açan katılımcı için giriş ekranında ayrı açıklama sun.
- **Geçiş** Başvuruya geçişte Next.js route loading durumu ekle. Küçük bir sinyal animasyonu, “Başvuru hazırlanıyor” metni ve statik azaltılmış hareket görünümüyle gerçek yüklemeyi göster. Form gönderilirken “Kod isteği işleniyor” veya “Belge taranıyor ve başvurun kaydediliyor” gibi işleme özel mesaj ver. Butonu çift gönderime karşı kilitle. Yapay süre ve uydurma ilerleme yüzdesi kullanma. Hata ve başarı mesajları klavye ve ekran okuyucuyla algılanabilir olsun.
- **Form tasarımı** Etkinlik kimliğini taşıyan kısa sinematik başlık, e-posta doğrulaması ve başvuru bilgileri için iki belirgin bölüm. Mobilde tek kolon, masaüstünde doğrulama ve form yan yana. Son tarih, 10 MB PDF sınırı ve aktivasyon sırası aynı ekranda anlaşılır olsun. SMTP, özel depolama veya tarama yapılandırması eksikse gerçek durum ekranda görülsün.
- **Organizatör çalışma alanı** Başvuru listesine panelden doğrudan erişim, kategori/kontenjan ve aday durumları, yetkili transkript erişimi, bağımsız puan ve yalnız yazara görünen özel not. Yapılandırılabilir ölçüt adı, ağırlık ve puan aralığı. Ağırlık toplamı 100 olmalı. Yeni sürüm eski notları ve puanları korur. Aralık içindeki puanı yüzdeye normalleştirip ağırlığıyla çarp, organizatör toplamlarının ortalamasını göster. 2. ve 3. sınıf ile önceki ret önceliklerini panelden ayarlanabilir tut ve aday kartında nedeni göster. Puan ve öncelikler karar desteği sağlar. Asil, yedek veya ret kararı organizatör tarafından gerekçeyle kaydedilir. Güncel belge üzerinden öğrencilik doğrulaması asil kararının önkoşuludur.
- **Oyun vitrini hareketi** Geniş kartları tek yatay şeride yerleştir. İnce imleçte fare şeridin sol/sağ kenarına yaklaştıkça kart sırası o yönde sınırlı hızla kayar. Merkeze dönünce, odak gidince ve şeritten çıkınca durur. Ok düğmeleri, klavye okları ve doğal dokunmatik kaydırma her zaman çalışır. Proje görseli kart içinde ayrıca imlece küçük bir parallax tepkisi verir. Hareket azaltıldığında sürekli fare tepkisi kapalı, manuel oklar anlık çalışır.

## Teknoloji ve dağıtım

- Mevcut Next.js App Router, React, strict TypeScript ve Tailwind/CSS tokenları. Kurulu Next.js sürümünün yerel kılavuzuna ve proje AGENTS.md dosyasına uy. Sunucu bileşeninde veri getir, hareketi küçük istemci bileşenine ver. UI, iş kuralı ve DB erişimini ayrı tut.
- PostgreSQL ve Drizzle ile normalize şema, migrasyon, ER, transaction, benzersizlik, yabancı anahtar ve indeksler. Better Auth, Argon2id ve veritabanı oturumu. Zod ile sunucu tarafı doğrulama. E-posta için PostgreSQL outbox, SMTP ve retry. Özel/genel dosya alanları için S3 uyumlu depolama ve ClamAV. PDF ve doğrulama QR kodu.
- VPS hedefi Docker Compose ve Caddy. Web ile oyun farklı origin’lerde. HTTPS ve gerçek uzak PostgreSQL, e-posta ve depolama yapılandırması. Dev/test/üretim ayrımı, `.env.example`, temiz Git geçmişi, yedek alma/geri yükleme prosedürü. Gerçek altyapı erişimi yoksa varsayılan örneklerle canlı teslim iddiasında bulunma.

## İşlevsel kapsam · PDF 01–20

1. Çoklu roller ve etkinlik kapsamı. Yönetici, organizatör, eğitmen, yardımcı, jüri, katılımcı, başvuru sahibi ve ziyaretçi. Çoklu organizatör, profil, etkinlikten rol kaldırma, hesap pasifleştirme, parola değişikliği/sıfırlama.
2. Etkinlik taslak/yayın/arşiv, aynı yıl çoklu etkinlik, önceki ayarlardan kopyalama. Ad, tarih, yer, iletişim, kurallar, aşamalar, görünürlük, kotalar, tema sürümleri, logo, kapak, arka plan, tipografi, ana sayfa düzeni, sponsorlar, ekip, SSS, geri sayım ve yayın ön izlemesi.
3. Üniversite e-postası ve aktif öğrencilik doğrulaması. OBS entegrasyonu varmış gibi davranma. Ad, öğrenci no, telefon, e-posta, fakülte/yüksekokul, bölüm, sınıf, GNO, kategori ve en fazla 10 MB transkript. İsteğe bağlı GitHub, portfolyo, deneyim, araçlar ve motivasyon. Dinamik alanlar, mükerrer engeli, süre içinde düzenleme, sonuç ve e-posta.
4. Filtreli aday inceleme, GitHub API/portfolyo ve güvenli transkript erişimi. Bağımsız puan, özel not, sürümlü kriter/ağırlık, 2. ve 3. sınıf ve önceki ret öncelikleri. Sıralama, asil/yedek, gerekçeli manuel seçim, dışa aktarım. **Belge yorumlama ve otomatik puanlama kuralları kullanıcıyla ayrı görüşmede netleşene kadar manuel, yetkili belge incelemesini koru.**
5. Atomik kabul ve kontenjan denetimi, hesap açma, süreli tek kullanımlık aktivasyon, katılım onay/ret, son tarih, boşalan koltuk için yedek daveti, e-posta durum ve yeniden deneme.
6. Eğitim takvimi, süre, konum, çoklu eğitmen/yardımcı, değişiklik bildirimi, not/sunum/PDF/kod/video/URL materyali, soru/yanıt ve değerlendirme.
7. Kişi/oturum/rol bazlı tarife, planlanan ve gerçekleşen süre, organizatör onayı, kuruş hassasiyetinde hesap, toplam maliyet, ödeme tarihi ve açıklaması. Önceki onayları koru, düzeltmeyi denetle, eğitmen sahibine özel erişim ve rapor.
8. Manuel ve süreli imzalı QR yoklama, geç katılım/mazeret, mükerrer engeli, yapılandırılabilir devam, uyarılar, kişisel durum ve değişiklik geçmişi.
9. İki kavram, iki renk, bir cümle varsayılanı. Yönetilebilir alan ve son tarih, eksik takibi, takımlar açıklanana kadar gizlilik, sonrasında yalnız ilgili takım.
10. Yapılandırılabilir boyut, sayı ve kategori dağılımıyla dengeli rastgele takım, ön izleme, yeniden oluşturma, gerekçeli manuel değişiklik ve geçmiş. Ayrılınca erişim iptali. Takım profili, logosu ve özel çalışma alanı.
11. Yarışma teması belirtilen zamanda sunucu tarafından açılır. Kurallar, geri sayım, gerekçeli süre uzatma, görev/paylaşım, Devlog, GitHub, eğitmen destek talepleri ve takip paneli.
12. Sürümlü teslim, son tarih, jüri için kesin sürüm, yayın onayı. Tam oyun meta verisi ve medya. HTML5 oyunları ayrı origin’de, ana oturuma erişemeyen sandbox iframe içinde çalıştır.
13. Dinamik jüri kriteri/aralığı/ağırlığı, atama, bağımsız taslak ve değişmez onay; geri bildirim, eksik takip, nihai skor, eşitlik, ödül ve zamanlanmış sonuç. Halkın favorisi ve atomik oy tekilliği.
14. Etkinlik/rol hedefli, zamanlanmış duyuru, uygulama içi/e-posta, okunma, şablon ve hatırlatma.
15. Foto/video, yorum/beğeni, etiket, şikâyet/moderasyon, albüm, filtre, herkese açık ve etkinlik içi görünürlük, canlı duvar ve görsel optimizasyon.
16. Katılımcı, eğitmen, yardımcı, jüri, ödül belgeleri, şablon ve koşullu otomatik üretim, benzersiz doğrulama numarası/QR, iptal ve geçmiş.
17. Sponsor ve ayni/nakdi katkı, bütçe, gelir/gider, eğitmen maliyeti, envanter, alan tahsisi, ikram, organizasyon görevleri ve maliyet raporu.
18. Tema ve kamusal içerik anlık görüntüsüyle kalıcı arşiv. Etkinlik ve ekip bilgisi, program, tema, oyun/ödül/sonuç, medya, istatistik, arama/yıl filtresi. Geçmişi ve kişisel veri gizliliğini koru.
19. Başvuru ve demografi, kategori, önceki başvuru, devam/süre, hakediş, teslim, jüri, sonuç, bütçe ve yıllar arası karşılaştırma. Grafik veya tablo, filtre, Excel/CSV ve uygun PDF.
20. Kural, eşik, kota, form alanı, tarife, tarihler, ödül ve temaları yönetim panelinden düzenlenebilir tasarla.

## Güvenlik, kalite ve kanıt · PDF 21–27

- Her mutasyonda rol, etkinlik ve kaynağı sunucuda doğrula. Parametreli SQL, XSS ve uygun CSRF koruması, hız sınırı, oturum iptali, hash/süre/atomik tüketim, güvenlik başlıkları ve denetim kaydı uygula. Kimlik, öğrenci verisi, ücret ve transkripti kısıtla. Loglarda hassas bilgi tutma. Dosya türünü, içeriğini, boyutunu, zararlı dosya taramasını, yolunu ve kotayı kontrol et. Oyun paketlerini ana sunucuda yürütme.
- **24 kabul senaryosunu ayrı raporla.** 01 mükerrer başvuru, 02 son koltuğa eşzamanlı kabul, 03 önceki ret, 04 e-posta hatasında kabul kaydı ve retry, 05 tek kullanımlık kimlik bilgisi, 06 yabancı transkript, 07 etkinlik yetkisi, 08 süresi dolmuş QR, 09 mükerrer yoklama, 10 eksik tasarımcı, 11 erken tema, 12 ayrılan üye, 13 geç teslim, 14 başkasının jüri puanı, 15 hatalı ağırlık, 16 eski onaylı hakediş, 17 süre düzeltmesi denetimi, 18 başkasının ücreti, 19 zararlı/izinsiz dosya, 20 arşiv temasının korunması, 21 GitHub kesintisi, 22 iptal belge, 23 HTML5 izolasyonu, 24 eşzamanlı oy.
- Typecheck, birim, PostgreSQL entegrasyonu, eşzamanlılık, en az bir uçtan uca senaryo ve üretim derlemesi. Mobil, masaüstü, klavye ve azaltılmış hareketi gerçek tarayıcıda ölç. Görsel performans, sayfalama, önbellek, görsel yükleme ve hata senaryolarını belgele. Test raporunda geçen, başarısız ve çalıştırılmayan durumları kanıtıyla ayır.
- Başvurusu açık, eğitim veya yarışma aşamasında ve tamamlanıp arşivlenmiş en az üç sentetik etkinlik. Kullanılabilir demo rol hesapları. README, kurulum/deploy, ER, mimari, yetki matrisi, API, tehdit analizi, test, yedek ve sınırlar. Teslim için GitHub ve gerçek HTTPS URL’si. Savunmaya hazırlanmak için her ana iş kuralının hangi servis ve testte olduğunu göster.
- Faz 0’da kapsam ve mimari, 1’de altyapı, 2’de etkinlik/başvuru/kabul, 3’te kamp/katılım/takım, 4’te yarışma/oyun/jüri, 5’te sosyal/arşiv/sertifika/bütçe, 6’da görsel iyileştirme, 7’de doğrulama ve teslim. Her özelliği doğrula ve küçük, gerçek değişikliği anlatan commit ile kaydet. Gizli değerler, gerçek öğrenci verisi ve kişisel notları Git’e dahil etme. Her turda teslim edilen kodu, açık gereksinimi, test kanıtını ve varsa altyapı engelini yaz.

## Referanslar

[Active Theory](https://activetheory.net/) · [Lusion Spaace](https://lusion.co/projects/spaace/) · [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)
