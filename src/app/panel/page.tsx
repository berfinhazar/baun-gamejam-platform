import { eq, isNull, and } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";
import { getDb } from "../../db/client";
import { events, eventRoles } from "../../db/schema";
import { getActor } from "../../modules/identity/access";

const roleNames = {
  organizer: "Organizatör", instructor: "Eğitmen", assistant: "Yardımcı eğitmen",
  juror: "Jüri", participant: "Katılımcı", applicant: "Başvuru sahibi",
};

export default async function PanelPage() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");

  const memberships = await getDb().select({
    id: eventRoles.id, title: events.title, role: eventRoles.role,
  }).from(eventRoles).innerJoin(events, eq(events.id, eventRoles.eventId))
    .where(and(eq(eventRoles.userId, actor.userId), isNull(eventRoles.revokedAt)));

  return (
    <Shell signedIn>
      <h1 className="page-title">Panel</h1>
      <div className="grid-cards">
        <section className="card">
          <h2>{actor.name}</h2>
          <p>{actor.email}</p>
          {actor.systemAdmin && <p>Sistem yöneticisi</p>}
          <div className="form">
            <Link className="button" href="/hesap">Hesap ayarları</Link>
            {actor.systemAdmin && <Link className="button button-secondary" href="/panel/hesaplar">Hesapları yönet</Link>}
          </div>
          <AuthForm endpoint="/api/auth/sign-out" submit="Çıkış yap" destination="/giris" secondary fields={[]} />
        </section>
        <section className="card">
          <h2>Etkinlik rollerin</h2>
          {memberships.length ? <ul className="list">{memberships.map((entry) => (
            <li key={entry.id}>{entry.title}<small>{roleNames[entry.role]}</small></li>
          ))}</ul> : <p>Atanmış etkinlik rolün bulunmuyor.</p>}
        </section>
      </div>
    </Shell>
  );
}
