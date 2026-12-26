# Transkript incelemesi ve savunma çalışması

## Sunumda gösterilecek akış

1. `/kayit` sayfasında deneme kodunu al. Kurgu bilgiler kullan. Transkript B dosyasını indir ve dosya alanından yükle. PDF içinde dönem ortalaması 3,70 ve genel ortalama 2,84 olarak yazılıdır.
2. Gönderim sonucunda 2,84 görünmeli. `/hoca` üzerinden aynı kaydın PDF’sini indir. Başvuru sahibi GANO giremez. Hoca belgeyi inceleyip gerekçesiyle onaylar veya ek belge ister.
3. Farklı deneme adresi ve okul numarası ile C dosyasını dene. Sadece dönem ortalaması vardır. Genel ortalama boş kalır. Hoca belgeye dayanarak GANO’yu teyit edemiyorsa ek belge istemelidir.
4. Onay veya puan eksikse asil ve yedek önizlemesindeki engeli göster. Ortak demo verilerini korumak için sunum sırasında kesinleştirmeyi kullanma.

## Kodun izlediği yol

- Form verisi `src/modules/admissions/form.ts` içindeki izinli alanlardan geçer. İstemcinin eklediği GANO işleme alınmaz.
- `src/modules/admissions/service.ts` kodu ve süreyi kontrol eder. PDF boyutu, MIME türü ve dosya imzası kontrol edilir. Gerçek yüklemeler için ClamAV gerekir. Ortak demoda yalnızca sunucunun ürettiği üç sentetik belgeyle bayt düzeyinde aynı dosyalar kabul edilir.
- `scripts/transcript-reader.mjs` metni standart girdiden ayrı bir Node sürecinde çıkarır. Veritabanı, depolama ve e-posta sırları sürece aktarılmaz. Süre 10 saniye, V8 eski nesil bellek sınırı 128 MiB, sayfa sınırı 40’tır. Bunlar tam işletim sistemi izolasyonu sağlamaz.
- `src/modules/admissions/transcript.ts` açıkça etiketlenmiş, aynı satırda yer alan dört üzerinden ondalık değerleri arar. Birbiriyle çelişen değerlerde tahmin yürütmez. Görüntü tabanlı PDF için OCR yoktur. Okunabilen bir değer belgenin gerçekliğini veya öğrenciliği kanıtlamaz.
- `extracted_gpa` ilk okumadır. `gpa` hocanın kontrol edebildiği değerdir. Boş değer sıfır sayılmaz. Güncel belge kimliği kontrol edilir. Not değişikliği denetim kaydına girer. Yeni PDF aynı başvurudaki önceki tamamlanmış puanları geçersiz kılar.
- Gerçek dosya özel depoya yazılır. İndirme, oturum ve etkinlik organizatörü yetkisi gerektirir. S3 bağlantısı 60 saniye geçerlidir. Demo dosyası sunucuda ilgili kurgu sürümünden tekrar üretilir.

## Test kanıtı ve sınırlar

`npm run typecheck`, `npm run lint`, `npm test` ve `npm run build` çalıştırıldı. 35 test geçti. Yerel demo için `LOCAL_DEMO_TEST=true npm run test:e2e -- tests/e2e/teacher.spec.ts --workers=1` komutuyla iki oyun ve başvuru akışı sınandı. Üç tarayıcı testi geçti.

- `tests/transcript.test.ts` üç PDF, dönem ve genel ortalama ayrımı, sınır değerler, uyuşmazlık, sahte içerik ve boyut kontrollerini sınar.
- `tests/final-list.test.ts` yanlış belge kimliği, geçersiz GANO, eksik inceleme, liste değişikliği ve yedek davetini sınar.
- `tests/e2e/teacher.spec.ts` forma 4,00 eklendiğinde PDF’den 2,84 okunmasını, yetkili indirmede dosya eşitliğini ve oturumsuz isteğin 401 almasını sınar.

Canlı SMTP, ClamAV, özel S3, gerçek kurum alan adı, yedekten dönüş ve internet üzerinden yayın bu yerel sonuçlarla doğrulanmış sayılmaz. Gerçek veri alınmadan önce ortak demo kapatılmalı, saklama ve güvenli silme süreleri uygulanmalı, altyapı kontrolleri ayrı ortamda yapılmalıdır.

## Canlı kod değişikliği için alıştırma

Yeni bir transkript biçiminde “Genel Başarı Ortalaması” kullanıldığını varsay. Önce `tests/transcript.test.ts` içinde “Genel Başarı Ortalaması 3,12” için 3.12 bekleyen bir test ve “Dönem Başarı Ortalaması 3,12” için boş sonuç bekleyen bir test yaz. İlk testin başarısız olduğunu göster. Sonra yalnızca genel ortalamayı kapsayan etiketi ekle. `npm test -- tests/transcript.test.ts` ile tekrar çalıştır. Etiket ve sayı belirsiz olduğunda neden elle inceleme gerektiğini açıkla.
