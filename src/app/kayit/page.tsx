import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "../../components/shell";
import { getPublicEvent, getPublicShowcase } from "../../theme/public-event";

export default async function RegistrationPage() {
  const event = await getPublicEvent();
  const { applicationOpen } = await getPublicShowcase(event?.id);
  if (event && applicationOpen) redirect(`/etkinlik/${event.slug}/basvuru`);
  return <Shell><section className="card narrow">
    <h1 className="page-title">Kamp başvurusu</h1>
    <p>Şu anda açık başvuru dönemi yok. Önceden davet aldıysan hesabına giriş yapabilirsin.</p>
    <div className="form">{event && <Link className="button" href={`/etkinlik/${event.slug}`}>Etkinliği incele</Link>}
      <Link className="button button-secondary" href="/giris">Hesabıma giriş yap</Link></div>
  </section></Shell>;
}
