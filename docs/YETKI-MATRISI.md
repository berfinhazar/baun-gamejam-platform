# Yetki matrisi

Roller etkinliğe özeldir. Aynı kişi bir etkinlikte katılımcı, diğerinde eğitmen olabilir. Yetki üç şeye bakar: **rol, etkinlik ve kaydın sahibi**. Kural `src/modules/identity/policy.ts` içindedir ve yazma işlemleri transaction içinde veritabanından yeniden denetler. Arayüzde bir düğmenin gizlenmesi yetki sayılmaz.

✓ etkinliğindeki tüm kayıtlar · **K** yalnızca kendi kaydı · **A** yalnızca atandığı kayıt · – yetkisiz

| Kaynak | Organizatör | Eğitmen ve asistan | Jüri | Katılımcı | Aday | Yönetici |
|---|---|---|---|---|---|---|
| Etkinlik ayarı, tema, kopyalama, arşiv | ✓ | – | – | – | – | Yalnızca yeni etkinlik oluşturur |
| Başvuru ve transkript | ✓ | – | – | – | – | – |
| Puan, gerekçe, yapay zekâ önerisi | ✓ (özel not K) | – | – | – | – | – |
| Davet yanıtı | – | – | – | K | K | – |
| Eğitim materyali ve yanıt | ✓ | A | – | Okur, soru sorar | – | – |
| Süre, tarife, hakediş onayı | ✓ | K (okur) | – | – | – | – |
| Yoklama | ✓ | – | – | K (QR) | – | – |
| Yaratıcı girdi | ✓ | – | – | K, takım açıklanınca takımı | – | – |
| Takım alanı ve teslim | Dağıtır, teslimleri görür | – | – | A (etkin üyelik) | – | – |
| Destek talebi | ✓ | ✓ | – | Kendi takımı | – | – |
| Yayınlanmamış oyun | ✓ | – | A | Kendi takımı | – | – |
| Jüri puanı | Atar, sonucu kesinleştirir | – | A (kesinleşene kadar) | – | – | – |
| Bütçe, sponsor, kaynak, rapor | ✓ | – | – | – | – | – |
| Belge | Verir, iptal eder | K | K | K | – | – |
| Denetim kaydı | Kendi etkinliği | – | – | – | – | Tümü |
| Hesap açma ve kapatma | – | – | – | – | – | ✓ |

Yönetici rolü etkinlik verisine erişim vermez. Aday transkripti veya hakediş görmesi gereken yönetici de o etkinlikte organizatör olmalıdır.

Roller kaldırılınca ya da üye takımdan çıkınca yetki bir sonraki istekte kalkar, çünkü oturumda rol saklanmaz. Kanıt: `tests/policy.test.ts`, `tests/acceptance.test.ts` 06, 07, 12, 14, 18 ve `tests/platform.test.ts`.
