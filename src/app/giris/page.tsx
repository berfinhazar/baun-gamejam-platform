import { DemoAccess } from "../../components/demo-access";
import styles from "../../components/access-frame.module.css";
import { AccessFrame } from "../../components/access-frame";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  return (
    <Shell>
      <AccessFrame title="Hesabına giriş yap" label="BAÜN Game Jam">
        <p>Katılımcı veya ekip hesabınla etkinlik paneline ulaş.</p>
        <AuthForm endpoint="/api/auth/sign-in/email" submit="Giriş yap" destination="/panel" fields={[
          { name: "email", label: "E-posta", type: "email", autoComplete: "username", maxLength: 254 },
          { name: "password", label: "Parola", type: "password", autoComplete: "current-password", maxLength: 128 },
        ]} />
        <Link className="underline" href="/sifremi-unuttum">Parolamı unuttum</Link>
        {(await searchParams).demo === "failed" && <p role="alert">Oturum açılamadı. Lütfen tekrar dene.</p>}
        <Link className="button button-secondary" href="/hoca">Hoca girişi · Başvuruları incele ↗</Link>
        <DemoAccess />
        <div className={styles.register}>
          <p>İlk kez mi katılıyorsun? Üniversite e-postanla başvur. Kabul edilirsen hesap açma bağlantın e-postana gelir.</p>
          <Link className="button button-secondary" href="/kayit">Yeni başvuru / kayıt ↗</Link>
        </div>
      </AccessFrame>
    </Shell>
  );
}
