import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { retentionCategories } from "../../modules/privacy/retention";

export const metadata: Metadata = { title: "Gizlilik · BAÜN Game Jam" };

export default function PrivacyPage() {
  return <Shell><article className="card prose">
    <h1 className="page-title">Gizlilik</h1>
    <p>Bu sayfa platformun hangi kişisel veriyi neden tuttuğunu, kimin görebildiğini ve ne zaman sildiğini açıklar.</p>
    <h2>Toplanan bilgiler</h2>
    <ul>
      <li>Başvuruda ad soyad, öğrenci numarası, üniversite e-postası, telefon, fakülte, bölüm, sınıf, not ortalaması, transkript ve form yanıtların alınır. Bunlar yalnızca aday değerlendirmesi ve iletişim için kullanılır.</li>
      <li>Kabul edilirsen yoklama, takım, teslim, eğitim sorusu ve belge kayıtların tutulur.</li>
      <li>Giriş denemelerini sınırlamak için ağ adresinin geri döndürülemeyen özeti kısa süre saklanır.</li>
    </ul>
    <h2>Kim görebilir</h2>
    <ul>
      <li>Başvurunu ve transkriptini yalnızca o etkinliğin organizatörleri açabilir. Eğitmenler, jüri ve diğer katılımcılar göremez.</li>
      <li>Yaratıcı girdilerin, takımlar açıklanana kadar sana özeldir. Sonra yalnızca takım arkadaşların görür.</li>
      <li>Belge doğrulama sayfası adını göstermez. Yalnızca belgenin geçerli olup olmadığını ve etkinliği gösterir.</li>
    </ul>
    <h2>Yapay zekâ ile ön puanlama</h2>
    <ul>
      <li>Yalnızca başvuru formunda ayrıca onay verirsen çalışır. Onay vermemek başvurunu olumsuz etkilemez, organizatör seni elle puanlar.</li>
      <li>OpenAI hizmetine motivasyon, deneyim ve araç yanıtların, not ortalaman, kategorin ve herkese açık GitHub depolarının özeti gönderilir. Adın, öğrenci numaran, iletişim bilgilerin ve transkriptin gönderilmez.</li>
      <li>Puan bir öneridir. Kabul ve ret kararını her zaman organizatör verir.</li>
    </ul>
    <h2>Nasıl korunur</h2>
    <ul>
      <li>Parolalar Argon2id özetiyle, öğrenci numarası ve gönderilecek e-postalar AES-256-GCM ile şifreli saklanır.</li>
      <li>Transkriptler herkese açık bir adreste tutulmaz. Her indirmede yetki yeniden denetlenir.</li>
      <li>Rol, puan, ödeme ve seçim işlemleri kimin yaptığıyla birlikte kaydedilir.</li>
    </ul>
    <h2>Ne kadar süre saklanır</h2>
    <p>Organizatör, etkinlik bitiminden sayılan bir süre belirler. Süre dolunca silme otomatik yapılır.</p>
    <ul>{Object.values(retentionCategories).map((category) => <li key={category.label}>{category.label}: önerilen süre {category.days} gün. {category.effect}</li>)}</ul>
    <h2>Çerezler</h2>
    <p>Yalnızca oturum çerezi ve seçtiğin açık veya koyu temayı hatırlayan çerez kullanılır. Reklam veya izleme çerezi yoktur.</p>
    <h2>Haklarını kullan</h2>
    <p>Verilerinin kopyasını <Link className="underline" href="/hesap">hesap ayarlarından</Link> indirebilirsin. Düzeltme veya silme için etkinlik sayfasındaki iletişim adresine yaz.</p>
  </article></Shell>;
}
