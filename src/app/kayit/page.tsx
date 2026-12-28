import { demoEnabled } from "../../modules/identity/demo";
import ApplyPage from "../etkinlik/[slug]/basvuru/page";
import { AccessFrame } from "../../components/access-frame";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "../../components/shell";
import { getPublicEvent, getPublicShowcase } from "../../theme/public-event";

export const dynamic = "force-dynamic";

export default async function RegistrationPage() {
  const event = await getPublicEvent();
  const { applicationOpen } = await getPublicShowcase(event?.id);
  if (demoEnabled() && event?.slug === "demo-basvuru") return <ApplyPage params={Promise.resolve({ slug: event.slug })} />;
  if (event && applicationOpen) redirect(`/etkinlik/${event.slug}/basvuru`);
  return <Shell><AccessFrame title="Kamp başvurusu" label="Katılım">
    <p>Şu anda açık başvuru dönemi yok. Kampa kabul edildiysen e-postandaki bağlantıyla açtığın hesaba giriş yapabilirsin.</p>
    <div className="form">{event && <Link className="button" href={`/etkinlik/${event.slug}`}>Etkinliği incele</Link>}
      <Link className="button button-secondary" href="/giris">Giriş yap</Link></div>
  </AccessFrame></Shell>;
}
