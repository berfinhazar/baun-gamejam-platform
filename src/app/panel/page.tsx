import { eq, isNull, isNotNull, and } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";
import { getDb } from "../../db/client";
import { events, eventRoles, teamMembers, teams } from "../../db/schema";
import { getActor } from "../../modules/identity/access";

const roleNames = {
  organizer: "Organizatör", instructor: "Eğitmen", assistant: "Yardımcı eğitmen",
  juror: "Jüri", participant: "Katılımcı", applicant: "Başvuru sahibi",
};

export default async function PanelPage() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");

  const memberships = await getDb().select({
    id: eventRoles.id, eventId: eventRoles.eventId, title: events.title, role: eventRoles.role,
  }).from(eventRoles).innerJoin(events, eq(events.id, eventRoles.eventId))
    .where(and(eq(eventRoles.userId, actor.userId), isNull(eventRoles.revokedAt)));

  const teamLinks = await getDb().select({ id: teams.id, name: teams.name }).from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId)).where(and(eq(teamMembers.userId, actor.userId),
      isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));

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
            <Link className="button button-secondary" href="/panel/davetler">Katılım davetleri</Link>
            <Link className="button button-secondary" href="/panel/belgeler">Belgelerim</Link>
            {actor.roles.some(({ role }) => role === "instructor" || role === "assistant") && <Link className="button button-secondary" href="/panel/hakedis">Eğitmen oturumlarım</Link>}
            {actor.roles.some(({ role }) => role === "participant") && <Link className="button button-secondary" href="/panel/egitimler">Eğitimlerim</Link>}
            {actor.roles.some(({ role }) => role === "juror") && <Link className="button button-secondary" href="/panel/juri">Jüri değerlendirmeleri</Link>}
            {actor.systemAdmin && <>
              <Link className="button button-secondary" href="/panel/hesaplar">Hesapları yönet</Link>
              <Link className="button button-secondary" href="/panel/etkinlikler/yeni">Yeni etkinlik</Link>
            </>}
          </div>
          <AuthForm endpoint="/api/auth/sign-out" submit="Çıkış yap" destination="/giris" secondary fields={[]} />
        </section>
        {!!teamLinks.length && <section className="card">
          <h2>Takımların</h2><ul className="list">{teamLinks.map((team) => <li key={team.id}>
            <Link href={`/panel/takim/${team.id}`} className="underline">{team.name}</Link></li>)}</ul>
        </section>}
        <section className="card">
          <h2>Etkinlik rollerin</h2>
          {memberships.length ? <ul className="list">{memberships.map((entry) => (
            <li key={entry.id}>{entry.title}<small>{roleNames[entry.role]}</small>{entry.role === "organizer" && <Link className="underline" href={`/panel/etkinlikler/${entry.eventId}`}>Etkinliği yönet</Link>}{entry.role === "organizer" && <> · <Link className="underline" href={`/panel/etkinlikler/${entry.eventId}/basvurular`}>Aday değerlendirme</Link></>}</li>
          ))}</ul> : <p>Atanmış etkinlik rolün bulunmuyor.</p>}
        </section>
      </div>
    </Shell>
  );
}
