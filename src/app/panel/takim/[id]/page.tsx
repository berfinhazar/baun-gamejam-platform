import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Shell } from "../../../../components/shell";
import { ActionForm } from "../../../../components/action-form";
import { getDb } from "../../../../db/client";
import { devlogPosts, games, submissions, supportRequests, teamMembers, teamTasks, teams, users } from "../../../../db/schema";
import { getActor, hasResourceAccess } from "../../../../modules/identity/access";
import { workOnTeam } from "../../../../modules/jam/actions";

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [team] = await db.select().from(teams).where(eq(teams.id, id));
  if (!team || !await hasResourceAccess(actor, "team", team.eventId, id)) notFound();
  const [roster, tasks, logs, support, versions] = await Promise.all([
    db.select({ id: users.id, name: users.name }).from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId))
      .where(and(eq(teamMembers.teamId, id), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt))),
    db.select().from(teamTasks).where(eq(teamTasks.teamId, id)).limit(100),
    db.select().from(devlogPosts).where(eq(devlogPosts.teamId, id)).orderBy(desc(devlogPosts.createdAt)).limit(30),
    db.select().from(supportRequests).where(eq(supportRequests.teamId, id)).orderBy(desc(supportRequests.createdAt)).limit(30),
    db.select({ id: submissions.id, version: submissions.version, title: submissions.title }).from(submissions).innerJoin(games, eq(games.id, submissions.gameId))
      .where(eq(games.teamId, id)).orderBy(desc(submissions.version)).limit(40),
  ]);
  function hidden(task: string) {
    return <><input type="hidden" name="task" value={task} /><input type="hidden" name="teamId" value={id} /></>;
  }
  return <Shell signedIn><h1 className="page-title">{team.name}</h1>
    <div className="grid-cards">
      <section className="card"><h2>Takım profili</h2><ul>{roster.map((item) => <li key={item.id}>{item.name}</li>)}</ul>
        <ActionForm action={workOnTeam} label="Profili kaydet">{hidden("profile")}
          <label>Takım adı<input name="name" defaultValue={team.name} required /></label>
          <label>Açıklama<textarea name="description" defaultValue={team.description ?? ""} required /></label>
          <label>GitHub bağlantısı<input type="url" name="githubUrl" defaultValue={team.githubUrl ?? ""} /></label>
        </ActionForm></section>
      <section className="card"><h2>Görevler</h2><ActionForm action={workOnTeam} label="Görev ekle">{hidden("todo")}
        <label>Başlık<input name="title" required /></label><label>Açıklama<textarea name="description" required /></label>
      </ActionForm><ul className="list">{tasks.map((task) => <li key={task.id}>{task.title}<small>{task.description}</small>
        <ActionForm action={workOnTeam} label="Durumu kaydet">{hidden("progress")}<input type="hidden" name="id" value={task.id} />
          <label>Durum<select name="status" defaultValue={task.status}><option value="open">Açık</option><option value="in_progress">Sürüyor</option><option value="done">Tamamlandı</option></select></label>
        </ActionForm></li>)}</ul></section>
      <section className="card"><h2>Geliştirme günlüğü</h2><ActionForm action={workOnTeam} label="Günlüğe ekle">{hidden("devlog")}
        <label>Başlık<input name="title" required /></label><label>İçerik<textarea name="body" required /></label>
      </ActionForm><ul className="list">{logs.map((log) => <li key={log.id}>{log.title}<small>{log.body}</small></li>)}</ul></section>
      <section className="card"><h2>Destek</h2><ActionForm action={workOnTeam} label="Destek iste">{hidden("support")}
        <label>Konu<input name="subject" required /></label>
      </ActionForm><ul className="list">{support.map((entry) => <li key={entry.id}>{entry.subject} · {entry.status}</li>)}</ul></section>
      <section className="card"><h2>Oyun teslimi</h2><ActionForm action={workOnTeam} label="Yeni sürüm gönder">{hidden("submit")}
        <label>Oyun adı<input name="title" required /></label><label>Tür<input name="genre" required /></label><label>Motor<input name="engine" required /></label>
        <label>Açıklama<textarea name="description" required /></label><label>Oynanış talimatları<textarea name="instructions" required /></label>
        <label>GitHub<input type="url" name="githubUrl" /></label><label>İndirme bağlantısı<input type="url" name="downloadUrl" /></label><label>Video<input type="url" name="videoUrl" /></label>
      </ActionForm><ul className="list">{versions.map((entry) => <li key={entry.id}>{entry.title} · Sürüm {entry.version}</li>)}</ul></section>
    </div>
  </Shell>;
}
