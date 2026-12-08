import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";

export default function SignInPage() {
  return (
    <Shell>
      <section className="card narrow">
        <h1 className="page-title">Giriş yap</h1>
        <AuthForm endpoint="/api/auth/sign-in/email" submit="Giriş yap" destination="/panel" fields={[
          { name: "email", label: "E-posta", type: "email", autoComplete: "username", maxLength: 254 },
          { name: "password", label: "Parola", type: "password", autoComplete: "current-password", maxLength: 128 },
        ]} />
      </section>
    </Shell>
  );
}
