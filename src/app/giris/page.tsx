import Link from "next/link";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";

export default function SignInPage() {
  return (
    <Shell>
      <section className="card narrow">
        <h1 className="page-title">Hesabına giriş yap</h1>
        <p>Davetle hesabını açan katılımcılar ve etkinlikte görevli ekip, jüri, eğitmen ve organizatörler buradan giriş yapar.</p>
        <AuthForm endpoint="/api/auth/sign-in/email" submit="Giriş yap" destination="/panel" fields={[
          { name: "email", label: "E-posta", type: "email", autoComplete: "username", maxLength: 254 },
          { name: "password", label: "Parola", type: "password", autoComplete: "current-password", maxLength: 128 },
        ]} />
        <div className="form"><p>İlk kez katılacaksan üniversite e-postanla başvur. Kabul edildiğinde hesap açma bağlantısı davetinle gönderilir.</p>
          <Link className="button button-secondary" href="/kayit">Yeni başvuru / kayıt ↗</Link>
        </div>
      </section>
    </Shell>
  );
}
