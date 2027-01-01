import { and, count, desc, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import "../../components/demo-access.css";
import { Shell } from "../../components/shell";
import { AccessFrame } from "../../components/access-frame";
import { AuthForm } from "../../components/auth-form";
import { getActor } from "../../modules/identity/access";
import { demoEnabled, teacherAccount } from "../../modules/identity/demo";
import { getDb } from "../../db/client";
import { applications, eventRoles, events } from "../../db/schema";

/** Filled events from the demo seed that only show what the other screens look like. */
const sampleEvents = ["demo-egitim", "demo-arsiv"];

export default async function TeacherPage() {
  const actor = await getActor(await headers());
  const sample = teacherAccount();
  if (!actor) return <Shell><AccessFrame title="Hoca girişi" label="Başvuru değerlendirme">
    <p>{demoEnabled() ? sample ? "Demo hesabı hazır. Giriş düğmesine basman yeterli." : "Başvuruları incelemek için sana iletilen kullanıcı adı ve parolayla giriş yap."
      : "Başvuruları incelemek için etkinliğin organizatör hesabıyla giriş yap."}</p>
    <AuthForm endpoint="/api/auth/sign-in/email" submit="Hoca paneline gir" destination="/hoca" fields={[
      demoEnabled()
        ? { name: "email", label: "Kullanıcı adı", type: "text", autoComplete: "username", maxLength: 254, defaultValue: sample?.login }
        : { name: "email", label: "E-posta", type: "email", autoComplete: "username", maxLength: 254 },
      { name: "password", label: "Parola", type: "password", autoComplete: "current-password", maxLength: 128, defaultValue: sample?.password },
    ]} />
    {sample && <section className="sample-account" aria-label="Demo hesabı">
      <h2>Demo hesabı</h2>
      <dl><dt>Kullanıcı adı</dt><dd>{sample.login}</dd><dt>Parola</dt><dd>{sample.password}</dd></dl>
      <p>Bu bir demo hesabıdır. İnceleme için hazırlandı, ortak kullanılır ve başvuruların çoğu kurgudur.</p>
    </section>}
    <Link href="/giris" className="underline">Hoca değilim, genel girişe dön</Link>
  </AccessFrame></Shell>;

  const rows = await getDb().select({ id: events.id, slug: events.slug, title: events.title, total: count(applications.id),
    finalized: events.selectionFinalizedAt, status: events.status })
    .from(events).innerJoin(eventRoles, eq(eventRoles.eventId, events.id))
    .leftJoin(applications, eq(applications.eventId, events.id))
    .where(and(eq(eventRoles.userId, actor.userId), eq(eventRoles.role, "organizer"), isNull(eventRoles.revokedAt)))
    .groupBy(events.id).orderBy(desc(count(applications.id)), desc(events.year), events.title);
  const isSample = (slug: string) => demoEnabled() && sampleEvents.includes(slug);
  const card = (row: (typeof rows)[number]) => <section className="card stack" key={row.id}>
    <p className="kicker">{row.total} başvuru · {row.finalized ? "Kesinleşti" : row.status === "archived" ? "Arşiv" : "İnceleme"}</p>
    <h2>{row.title}</h2>
    {row.status === "published" && <Link className="button" href={`/panel/etkinlikler/${row.id}/siralama`}>Sıralı listeyi aç ve seç ↗</Link>}
    <Link className={row.status === "published" ? "world-text-link" : "button"} href={`/panel/etkinlikler/${row.id}/basvurular#adaylar`}>Başvuruları incele ↗</Link>
  </section>;
  return <Shell signedIn>
    <header className="dashboard-banner">
      <p className="kicker">Hoca paneli · {demoEnabled() ? "Organizatör" : actor.name}</p>
      <h1 className="page-title">Başvurular</h1>
      <p>Adayları iyiden kötüye sıralanmış listede incele, uygun bulduklarını onayla. Kabul e-postası onayından sonra gönderilir.</p>
    </header>
    {!rows.length && <p>Bu hesapta başvuru inceleme yetkisi yok. Etkinlikte organizatör yetkisi gerekiyor.</p>}
    <div className="grid-cards">{rows.filter(row => !isSample(row.slug)).map(card)}</div>
    {rows.some(row => isSample(row.slug)) && <section className="stack" aria-labelledby="ornek-etkinlikler">
      <h2 id="ornek-etkinlikler">Örnek etkinlikler</h2>
      <p>Takım, jüri, bütçe ve arşiv ekranlarını dolu göstermek için hazırlandı. Başvuruları kurgudur, değerlendirmen gerekmez.</p>
      <div className="grid-cards">{rows.filter(row => isSample(row.slug)).map(card)}</div>
    </section>}
    <AuthForm endpoint="/api/auth/sign-out" submit="Hesap değiştir" destination="/hoca" secondary fields={[]} />
  </Shell>;
}
