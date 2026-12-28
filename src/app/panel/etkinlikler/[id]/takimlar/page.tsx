import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { ActionForm } from "../../../../../components/action-form";
import { EventNav } from "../../../../../components/event-nav";
import { ScopeFields } from "../../../../../components/scope-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { eventCategories, eventRoles, teamChanges, teamGenerations, teamMembers, teams, users } from "../../../../../db/schema";
import { organizerPage } from "../../../../../modules/events/guard";
import { finalizeTeams, prepareTeams } from "../../../../../modules/operations/actions";
import { changeTeam } from "../../../../../modules/teams/actions";

const states = { preview: "Ön izleme", published: "Yayında", superseded: "Eski dağılım" };
const actions = { join: "Takıma eklendi", leave: "Takımdan çıkarıldı", move: "Takıma taşındı" };

export default async function TeamsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id, event } = await organizerPage(params);
  const db = getDb();
  const actor = alias(users, "actor");
  const [categories, generations, roster, participants, changes] = await Promise.all([
    db.select({ id: eventCategories.id, label: eventCategories.label, people: sql<number>`(select count(*)::int from event_roles r join applications a on a.user_id = r.user_id and a.event_id = r.event_id
      join invitations i on i.application_id = a.id and i.status = 'confirmed' join users u on u.id = r.user_id and u.active
      where r.event_id = ${id} and r.role = 'participant' and r.revoked_at is null and a.category_id = event_categories.id)` })
      .from(eventCategories).where(eq(eventCategories.eventId, id)).orderBy(asc(eventCategories.label)),
    db.select({ id: teamGenerations.id, state: teamGenerations.state, createdAt: teamGenerations.createdAt, actor: users.name }).from(teamGenerations)
      .innerJoin(users, eq(users.id, teamGenerations.actorId)).where(eq(teamGenerations.eventId, id)).orderBy(desc(teamGenerations.createdAt)).limit(20),
    db.select({ teamId: teams.id, team: teams.name, state: teamGenerations.state, member: users.name, category: eventCategories.label,
      progress: sql<string | null>`(select t.done || ' / ' || t.total from (select count(*) filter (where status = 'done') as done, count(*) as total from team_tasks where team_id = teams.id) t where t.total > 0)`,
      versions: sql<number>`(select count(*)::int from submissions s join games g on g.id = s.game_id where g.team_id = teams.id)`,
    }).from(teams).innerJoin(teamGenerations, eq(teamGenerations.id, teams.generationId))
      .leftJoin(teamMembers, and(eq(teamMembers.teamId, teams.id), isNull(teamMembers.leftAt)))
      .leftJoin(users, eq(users.id, teamMembers.userId)).leftJoin(eventCategories, eq(eventCategories.id, teamMembers.categoryId))
      .where(and(eq(teams.eventId, id), sql`${teamGenerations.state} <> 'superseded'`)).orderBy(asc(teams.name), asc(users.name)),
    db.select({ id: users.id, name: users.name, team: teams.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
      .leftJoin(teamMembers, and(eq(teamMembers.userId, users.id), eq(teamMembers.eventId, id), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)))
      .leftJoin(teams, eq(teams.id, teamMembers.teamId))
      .where(and(eq(eventRoles.eventId, id), eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt), eq(users.active, true))).orderBy(asc(users.name)),
    db.select({ id: teamChanges.id, action: teamChanges.action, reason: teamChanges.reason, at: teamChanges.changedAt, team: teams.name, member: users.name, actor: actor.name })
      .from(teamChanges).innerJoin(teams, eq(teams.id, teamChanges.teamId)).innerJoin(users, eq(users.id, teamChanges.userId)).innerJoin(actor, eq(actor.id, teamChanges.actorId))
      .where(eq(teamChanges.eventId, id)).orderBy(desc(teamChanges.changedAt)).limit(50),
  ]);
  const preview = generations.find(({ state }) => state === "preview");
  const grouped = (state: string) => [...new Map(roster.filter((row) => row.state === state).map((row) => [row.teamId, row])).values()]
    .map((team) => ({ ...team, members: roster.filter((row) => row.teamId === team.teamId && row.member) }));
  const active = grouped("published");
  const time = (date: Date) => date.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "medium", timeStyle: "short" });
  const list = (items: typeof active) => <div className="grid-cards">{items.map((team) => <section className="card" key={team.teamId}><h3>{team.team}</h3>
    {team.state === "published" && <p className="muted">{team.progress ? `${team.progress} iş tamamlandı` : "İş planı yok"} · {team.versions ? `${team.versions} teslim sürümü` : "Teslim yok"}</p>}
    <ul className="list">{team.members.map((row, index) => <li key={index}>{row.member}<small>{row.category}</small></li>)}</ul></section>)}</div>;

  return <Shell signedIn><h1 className="page-title">Takımlar</h1><EventNav id={id} current="/takimlar" />
    <section className="card"><h2>Takım oluştur</h2>
      <p>Katılımını onaylayanlar kategorilere göre rastgele dağıtılır. Yeterli kişi yoksa dağılım oluşturulmaz.</p>
      <ActionForm action={prepareTeams} label="Dağılımı ön izle"><ScopeFields eventId={id} />
        <div className="grid-cards">
          <label>Takım sayısı<input name="teamCount" type="number" min={1} max={100} required /></label>
          {categories.map((category) => <label key={category.id}>Takım başına {category.label.toLocaleLowerCase("tr")} ({category.people} kişi uygun)
            <input name={`category.${category.id}`} type="number" min={0} max={30} defaultValue={category.people ? 1 : 0} required /></label>)}
        </div>
      </ActionForm>
    </section>
    {preview && <section className="card"><h2>Ön izleme</h2>{list(grouped("preview"))}
      <ActionForm action={finalizeTeams} label="Takımları yayınla" confirm="Aktif takım üyelikleri bu dağılımla güncellensin mi?"><ScopeFields eventId={id} generationId={preview.id} /></ActionForm></section>}
    {!!active.length && <><h2>Yayındaki takımlar</h2>{list(active)}
      <section className="card"><h2>Takım değişikliği</h2><ActionForm action={changeTeam} label="Değişikliği kaydet" confirm="Katılımcının eski takımına erişimi hemen kapanır. Devam edilsin mi?"><ScopeFields eventId={id} />
        <label>Katılımcı<select name="userId">{participants.map((row) => <option key={row.id} value={row.id}>{row.name} · {row.team ?? "Takımsız"}</option>)}</select></label>
        <label>Yeni takım<select name="teamId">{active.map((team) => <option key={team.teamId} value={team.teamId}>{team.team}</option>)}<option value="">Takımdan çıkar</option></select></label>
        <label>Gerekçe<input name="reason" minLength={5} maxLength={500} required /></label></ActionForm></section></>}
    {!!changes.length && <section className="card"><h2>Değişiklik geçmişi</h2><ul className="list">{changes.map((row) => <li key={row.id}>{row.member} · {actions[row.action]} · {row.team}<small>{time(row.at)} · {row.actor} · {row.reason}</small></li>)}</ul></section>}
    {!!generations.length && <section className="card"><h2>Dağılım geçmişi</h2><ul className="list">{generations.map((row) => <li key={row.id}>{states[row.state]}<small>{time(row.createdAt)} · {row.actor}</small></li>)}</ul></section>}
  </Shell>;
}
