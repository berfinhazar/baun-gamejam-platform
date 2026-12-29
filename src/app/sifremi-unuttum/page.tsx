import type { Metadata } from "next";
import Link from "next/link";
import { AccessFrame } from "../../components/access-frame";
import { AuthForm } from "../../components/auth-form";
import { Shell } from "../../components/shell";

export const metadata: Metadata = { title: "Parolamı unuttum · BAÜN Game Jam", robots: { index: false } };

export default function ForgotPasswordPage() {
  return <Shell>
    <AccessFrame title="Parolanı yenile" label="Hesap erişimi">
      <p>Hesabının e-posta adresini yaz. 30 dakika geçerli, tek kullanımlık bir bağlantı göndereceğiz.</p>
      <AuthForm endpoint="/api/auth/forgot-password" submit="Bağlantı gönder"
        success="Bu adrese ait etkin bir hesap varsa bağlantı gönderildi. Gelen kutunu ve spam klasörünü kontrol et." fields={[
          { name: "email", label: "E-posta", type: "email", autoComplete: "username", maxLength: 254 },
        ]} />
      <Link className="button button-secondary" href="/giris">Giriş sayfasına dön</Link>
    </AccessFrame>
  </Shell>;
}
