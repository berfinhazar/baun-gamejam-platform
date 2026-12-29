# Canlı yayın

Canlı adres: https://baun-berfin-gamejam.onrender.com (hoca girişi: `/hoca`)

Site, oyun sitesi ve veritabanı `render.yaml` ile Render üzerinde birlikte kurulur. Parolalar ve anahtarlar yalnızca Render ekranına yazılır. Depo herkese açık olduğu için hiçbirini dosyaya veya commit'e ekleme.

## 1. E-posta göndericisi

Render'ın ücretsiz planı SMTP portlarını (25, 465, 587) kapatır. Bu yüzden Gmail uygulama şifresi canlıda çalışmaz. İletiler Brevo'nun HTTPS arayüzüyle gider.

1. [Brevo](https://www.brevo.com) hesabı aç.
2. Senders bölümünde gönderici olarak kendi e-posta adresini ekle ve gelen 6 haneli kodla doğrula.
3. SMTP & API bölümünde bir **API key** oluştur. SMTP key burada çalışmaz.
4. Security > Authorized IPs altında bilinmeyen IP engeli açıksa kapat. Render'ın çıkış adresi sabit değildir.

Alan adı olmayan bir göndericiden (ör. gmail.com) giden iletiler spam klasörüne düşebilir.

## 2. Render kurulumu

1. [Kurulum ekranını aç](https://render.com/deploy?repo=https://github.com/berfinhazar/baun-gamejam-platform) ve GitHub ile giriş yap.
2. İstenen değerleri gir:

| Değişken | Değer |
|---|---|
| `BREVO_API_KEY` | Brevo API anahtarı |
| `COURSE_SMTP_FROM` | Brevo'da doğrulanan gönderici adresi |
| `COURSE_MAIL_INBOX` | Kurgu adaylara yazılan iletilerin geleceği kendi adresin |
| `OPENAI_API_KEY` | OpenAI anahtarı |

3. Kurulum bitince `baun-berfin-gamejam` servisinin adresini aç. Oyun sitesinin adresi `https://baun-berfin-oyun.onrender.com` değilse web servisindeki `GAMES_ORIGIN` değerini düzelt.

İsteğe bağlı `OPENAI_MODEL` ve `GITHUB_TOKEN` (izinsiz, yalnızca herkese açık veriyi okuyan belirteç) sonradan Environment bölümünden eklenebilir.

## 3. Hoca hesabı

- Adres: `https://<site adresi>/hoca`
- Kullanıcı adı: `hoca`
- Parola: giriş formunun altında yazar ve formda hazır gelir. Hocanın giriş düğmesine basması yeterlidir.

Parola her kurulumda ayrı üretilir. Kendin belirlemek için web servisine en az 12 karakterlik `TEACHER_PASSWORD` ekle. Hesabı sayfadan kaldırmak için `SHOW_TEACHER_ACCOUNT=false` ekle.

Bu hesabı siteyi açan herkes kullanabilir: başvuruları görebilir ve listeyi kesinleştirebilir. Yönetici hesabını (`administrator@gamejam.example.test`) açamaz. Onun parolası `DEMO_PASSWORD` değeridir, sayfada görünmez ve paylaşılmamalıdır. Hoca incelemeden hemen önce listenin açık olduğunu kontrol et, gerekirse 5. adımla sıfırla.

## 4. Kontrol

1. `/api/health` adresi `ok` döndürür.
2. `/kayit` sayfasından kendi adresine kod iste ve bir deneme başvurusu gönder.
3. `/hoca` girişinde 70 kurgu başvuruyu ve kendi başvurunu gör.

Kurgu adaylar, öğrenci numaraları ve notlar uydurmadır. Transkriptleri gerçek belgenin düzenini izler, fakat her sayfasında kurgu olduğu yazar ve mühür, barkod ya da doğrulama kodu taşımaz.

Kod gelmezse Render'daki Logs bölümüne bak. `HTTP_401` anahtarın veya IP engelinin, `HTTP_400` gönderici adresinin yanlış olduğunu gösterir.

## 5. Teslimden önce sıfırlama

Listeyi kesinleştirmek geri alınamaz. Denemelerinden sonra hocaya temiz bir liste bırakmak için web servisine `DEMO_RESET` değişkenini o anki Türkiye saatiyle ekle, örneğin `2027-01-05 14:30`. Servis yeniden başlarken demo veritabanı bir kez silinip baştan kurulur. Değişken kalsa da sonraki açılışlar veriyi silmez.

## Ücretsiz planın sınırları

- Ücretsiz veritabanı oluşturulduktan 30 gün sonra kapanır. Kurulumu teslim tarihine göre yap veya veritabanını ücretli plana geçir.
- 15 dakika ziyaret olmazsa site uyur. Sonraki ilk açılış yaklaşık bir dakika sürer ve bekleyen e-postalar o zaman gider. Sunumdan önce siteyi bir kez aç.
- Bir Render hesabında aynı anda tek ücretsiz veritabanı bulunur.
