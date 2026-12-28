import { and, count, eq, isNotNull, isNull, lte } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "../../components/shell";
import { AuthForm } from "../../components/auth-form";
import { getDb } from "../../db/client";
import { events, eventRoles, notifications, teamMembers, teams } from "../../db/schema";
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

  const [{ unread }] = await getDb().select({ unread: count() }).from(notifications)
    .where(and(eq(notifications.userId, actor.userId), isNull(notifications.readAt), lte(notifications.visibleAt, new Date())));

  return (
    <Shell signedIn>
      <header className="dashboard-banner">
        <p className="kicker">{actor.systemAdmin ? "Sistem yöneticisi" : "BAÜN Game Jam"}</p>
        <h1 className="page-title">Panel<span aria-hidden="true">.</span></h1>
        <p>{actor.name} · {actor.email}</p>
      </header>

      <div className="dashboard-layout">
        <aside className="card dashboard-menu">
          <h2>Hesabım</h2>
          <nav aria-label="Hesap ve görevler">
            {actor.roles.some(({ role }) => role === "organizer") && <Link href="/hoca">Hoca paneli · Başvurular</Link>}
            <Link href="/panel/bildirimler">Bildirimler{unread > 0 && <span className="count-badge" aria-label={`${unread} okunmamış`}>{unread}</span>}</Link>
            {actor.roles.some(({ role }) => ["organizer", "instructor", "assistant"].includes(role)) && <Link href="/panel/destek">Destek talepleri</Link>}
            <Link href="/hesap">Hesap ayarları</Link>
            <Link href="/panel/davetler">Katılım davetleri</Link>
            <Link href="/panel/belgeler">Belgelerim</Link>
            {actor.roles.some(({ role }) => role === "instructor" || role === "assistant") && <Link href="/panel/hakedis">Eğitmen oturumlarım</Link>}
            {actor.roles.some(({ role }) => role === "participant") && <Link href="/panel/egitimler">Eğitimlerim</Link>}
            {actor.roles.some(({ role }) => role === "juror") && <Link href="/panel/juri">Jüri değerlendirmeleri</Link>}
            {actor.systemAdmin && <>
              <Link href="/panel/hesaplar">Hesapları yönet</Link>
              <Link href="/panel/etkinlikler/yeni">Yeni etkinlik</Link>
              <Link href="/panel/denetim">Sistem denetimi</Link>
            </>}
          </nav>
          <AuthForm endpoint="/api/auth/sign-out" submit="Çıkış yap" destination="/giris" secondary fields={[]} />
        </aside>

        <div className="stack dashboard-content">
          <nav className="grid-cards" aria-label="Topluluk">
            <Link className="card dashboard-shortcut" href="/panel/yaratici">
              <span className="kicker">Fikirler</span>
              <strong>Yaratıcı girdiler</strong>
            </Link>
            <Link className="card dashboard-shortcut" href="/panel/duvar">
              <span className="kicker">Paylaşım</span>
              <strong>Topluluk duvarı</strong>
            </Link>
          </nav>
          <section className="card">
            <h2>Etkinlik rollerin</h2>
            {memberships.length ? <ul className="list">{memberships.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.title}</strong>
                <small>{roleNames[entry.role]}</small>
                {entry.role === "organizer" && <div className="actions">
                  <Link className="button" href={`/panel/etkinlikler/${entry.eventId}`}>Etkinliği yönet</Link>
                  <Link className="button button-secondary" href={`/panel/etkinlikler/${entry.eventId}/basvurular`}>Aday değerlendirme</Link>
                  <Link className="button button-secondary" href={`/panel/etkinlikler/${entry.eventId}/istatistik`}>İstatistikler</Link>
                </div>}
              </li>
            ))}</ul> : <>
              <p className="muted">Atanmış etkinlik rolün bulunmuyor.</p>
              <Link className="button button-secondary" href="/#program">Programı incele</Link>
            </>}
          </section>
          {!!teamLinks.length && <section className="card">
            <h2>Takımların</h2>
            <ul className="list">{teamLinks.map((team) => <li key={team.id}>
              <Link href={`/panel/takim/${team.id}`} className="underline">{team.name}</Link>
            </li>)}</ul>
          </section>}
        </div>
      </div>
    </Shell>
  );
}
