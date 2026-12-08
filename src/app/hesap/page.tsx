import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";
import { getActor } from "../../modules/identity/access";

export default async function AccountPage() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");

  return (
    <Shell signedIn>
      <h1 className="page-title">Hesap ayarları</h1>
      <div className="grid-cards">
        <section className="card">
          <h2>Profil</h2>
          <AuthForm key={actor.name} endpoint="/api/auth/update-user" submit="Profili kaydet" success="Profil güncellendi." fields={[
            { name: "name", label: "Ad soyad", autoComplete: "name", defaultValue: actor.name, maxLength: 100 },
          ]} />
        </section>
        <section className="card">
          <h2>Parola değiştir</h2>
          <AuthForm endpoint="/api/auth/change-password" submit="Parolayı güncelle" success="Parola güncellendi." fields={[
            { name: "currentPassword", label: "Geçerli parola", type: "password", autoComplete: "current-password", maxLength: 128 },
            { name: "newPassword", label: "Yeni parola (en az 12 karakter)", type: "password", autoComplete: "new-password", minLength: 12, maxLength: 128 },
          ]} values={{ revokeOtherSessions: true }} />
        </section>
        <section className="card">
          <h2>Diğer oturumlar</h2>
          <AuthForm endpoint="/api/auth/revoke-other-sessions" submit="Diğer cihazlardan çıkış yap" success="Diğer oturumlar sonlandırıldı." secondary fields={[]} />
        </section>
      </div>
    </Shell>
  );
}
