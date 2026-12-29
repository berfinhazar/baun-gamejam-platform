import { DemoAccess } from "../../components/demo-access";
import styles from "../../components/access-frame.module.css";
import { AccessFrame } from "../../components/access-frame";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ demo?: string; devam?: string }> }) {
  const { demo, devam } = await searchParams;
  // Yalnızca bilinen sayfaya dönülür, adresten gelen değer yönlendirmede kullanılmaz.
  const invited = devam === "davetler";
  return (
    <Shell>
      <AccessFrame title="Giriş yap" label="Hesabı olanlar için">
        <p>{invited ? "Başvuruda kullandığın e-posta adresi ve parolanla giriş yap. Ardından katılım davetin açılır."
          : "Kampa kabul edilen katılımcılar, eğitmenler, jüri ve organizasyon ekibi buradan girer."}</p>
        <AuthForm endpoint="/api/auth/sign-in/email" submit="Giriş yap" destination={invited ? "/panel/davetler" : "/panel"} fields={[
          { name: "email", label: "E-posta", type: "email", autoComplete: "username", maxLength: 254 },
          { name: "password", label: "Parola", type: "password", autoComplete: "current-password", maxLength: 128 },
        ]} />
        <Link className="underline" href="/sifremi-unuttum">Parolamı unuttum</Link>
        {demo === "failed" && <p role="alert">Oturum açılamadı. Lütfen tekrar dene.</p>}
        <nav className={styles.choices} aria-label="Diğer seçenekler">
          <Link href="/kayit"><strong>Kampa başvurmak istiyorum</strong><span>Hesap gerekmez. Kabul edilirsen hesap açma bağlantın e-postana gelir.</span></Link>
          <Link href="/hoca"><strong>Hoca girişi</strong><span>Başvuruları incele ve onayla.</span></Link>
        </nav>
        <DemoAccess />
      </AccessFrame>
    </Shell>
  );
}
