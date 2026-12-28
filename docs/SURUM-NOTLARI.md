# Sürüm notları

## 1.0 adayı · 28 Aralık 2026

**Yeni**
- Yapay zekâ ile ön puanlama, sıralı aday listesi ve hoca onayıyla kabul e-postası. Site genelinde günlük 1000, toplam 3000 istek sınırı
- Macera temalı navbar ve bölüme göre değişen ortam sesi
- Parola sıfırlama, veri saklama süresi, kişisel veri dökümü ve gizlilik sayfası
- Oyun paketi yükleme, yalıtılmış oynatma, destek talebi yanıtları
- Rol bazlı duyuru, bildirim, hatırlatma ve e-posta şablonları
- Envanter, salon, ikram, görev ve maliyet ekranları, XLSX ve PDF rapor
- Açık tema, etkinlik görselleri, ön izleme, geri sayım, hata sayfaları
- Arşivde ekip, takım, herkese açık medya ve sayılar

**Güvenlik**
- Her istekte yenilenen nonce ile CSP
- ZIP yolu, boyutu ve türü denetimi
- Yayımlanmamış ve etkinliğe özel dosyalarda sahiplik denetimi

**Kalite**
- 24 kabul senaryosu, PGlite ve PostgreSQL üzerinde CI
- Performans ölçümü, erişilebilirlik taraması, geri yüklemeyi doğrulayan yedek betiği

**Yükseltme**: `npm run db:migrate` çalıştır. `APP_DATA_KEY` değerini değiştirme.

## 0.1 · Aralık 2026 başı

Etkinlik, başvuru, seçim, eğitim, takım, teslim, jüri ve sertifika akışlarının ilk sürümü.
