import styles from "../../components/access-frame.module.css";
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
      <div className={styles.account}>
        <header>
          <span className={styles.label}>BAÜN Game Jam</span>
          <h1>Hesap ayarları</h1>
        </header>
        <section className="card">
          <h2>Profil</h2>
          <p>Etkinlik panelinde görünen adını düzenle.</p>
          <AuthForm key={actor.name} endpoint="/api/auth/update-user" submit="Profili kaydet" success="Profil güncellendi." fields={[
            { name: "name", label: "Ad soyad", autoComplete: "name", defaultValue: actor.name, maxLength: 100 },
          ]} />
        </section>
        <section className="card">
          <h2>Parola değiştir</h2>
          <p>Parolanı değiştirdiğinde diğer oturumların kapanır.</p>
          <AuthForm endpoint="/api/auth/change-password" submit="Parolayı güncelle" success="Parola güncellendi." fields={[
            { name: "currentPassword", label: "Geçerli parola", type: "password", autoComplete: "current-password", maxLength: 128 },
            { name: "newPassword", label: "Yeni parola (en az 12 karakter)", type: "password", autoComplete: "new-password", minLength: 12, maxLength: 128 },
          ]} values={{ revokeOtherSessions: true }} />
        </section>
        <section className="card">
          <h2>Diğer oturumlar</h2>
          <p>Bu cihazdaki oturumun açık kalır.</p>
          <AuthForm endpoint="/api/auth/revoke-other-sessions" submit="Diğer cihazlardan çıkış yap" success="Diğer oturumlar sonlandırıldı." secondary fields={[]} />
          <h2>Verilerim</h2>
          <p>Hesabına bağlı kayıtların bir kopyasını indir. Hangi verinin neden tutulduğu <a className="underline" href="/gizlilik">gizlilik sayfasında</a> yazıyor.</p>
          <a className="button button-secondary" href="/api/verilerim" download>Verilerimi indir</a>
        </section>
      </div>
    </Shell>
  );
}
