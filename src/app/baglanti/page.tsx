import Link from "next/link";
import { AccessFrame } from "../../components/access-frame";
import type { Metadata } from "next";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";

export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

export default async function PasswordLinkPage({ searchParams }: {
  searchParams: Promise<{ token?: string; purpose?: string }>;
}) {
  const { token, purpose } = await searchParams;
  const valid = typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token)
    && (purpose === "activate" || purpose === "reset");

  return (
    <Shell>
      <AccessFrame title="Parola belirle" label="Hesap erişimi">
        {valid ? <AuthForm endpoint="/api/auth/complete-password" submit="Parolayı kaydet" destination={purpose === "activate" ? "/giris?devam=davetler" : "/giris"}
          values={{ token, purpose }} fields={[
            { name: "password", label: "Yeni parola (en az 12 karakter)", type: "password", autoComplete: "new-password", minLength: 12, maxLength: 128 },
          ]} /> : <>
          <p>Bağlantı geçersiz. Parolanı belirlemek için e-postana gelen bağlantının tamamını aç.</p>
          <Link className="button button-secondary" href="/giris">Giriş sayfasına dön</Link>
        </>}
      </AccessFrame>
    </Shell>
  );
}
