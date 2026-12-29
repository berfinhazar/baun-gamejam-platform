import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Countdown } from "../../../../components/countdown";
import { ActionForm } from "../../../../components/action-form";
import { DateField } from "../../../../components/date-field";
import { Shell } from "../../../../components/shell";
import { SupportThread, supportStatus } from "../../../../components/support-thread";
import { UploadForm } from "../../../../components/upload-form";
import { getDb } from "../../../../db/client";
import { devlogPosts, events, games, jamSettings, jurySelections, submissions, supportMessages, supportRequests, teamMembers, teamTasks, teams, users } from "../../../../db/schema";
import { getActor, hasResourceAccess } from "../../../../modules/identity/access";
import { workOnTeam } from "../../../../modules/jam/actions";
import { playUrl } from "../../../../modules/jam/play";

const taskStatus = { open: "Açık", in_progress: "Sürüyor", done: "Tamamlandı" };

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [record] = await db.select({ team: teams, timezone: events.timezone, status: events.status }).from(teams)
    .innerJoin(events, eq(events.id, teams.eventId)).where(eq(teams.id, id));
  if (!record || !await hasResourceAccess(actor, "team", record.team.eventId, id)) notFound();
  const { team, timezone } = record;
  const now = new Date();
  const [roster, tasks, logs, support, versions, [jam], [locked], [reveal]] = await Promise.all([
    db.select({ id: users.id, name: users.name, role: teamMembers.roleLabel }).from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId))
      .where(and(eq(teamMembers.teamId, id), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt))).orderBy(users.name),
    db.select().from(teamTasks).where(eq(teamTasks.teamId, id)).orderBy(asc(teamTasks.dueAt), teamTasks.id).limit(100),
    db.select().from(devlogPosts).where(eq(devlogPosts.teamId, id)).orderBy(desc(devlogPosts.createdAt)).limit(30),
    db.select().from(supportRequests).where(eq(supportRequests.teamId, id)).orderBy(desc(supportRequests.createdAt)).limit(30),
    db.select({ id: submissions.id, version: submissions.version, title: submissions.title, at: submissions.submittedAt, artifact: submissions.artifactId })
      .from(submissions).innerJoin(games, eq(games.id, submissions.gameId)).where(eq(games.teamId, id)).orderBy(desc(submissions.version)).limit(40),
    // Tema yalnız açıklama zamanından sonra sorguya girer.
    db.select({ theme: jamSettings.theme, rules: jamSettings.rules, deadline: jamSettings.deadline }).from(jamSettings)
      .where(and(eq(jamSettings.eventId, team.eventId), lte(jamSettings.revealAt, now))),
    db.select({ id: jurySelections.id }).from(jurySelections).innerJoin(games, eq(games.id, jurySelections.gameId)).where(eq(games.teamId, id)).limit(1),
    db.select({ at: jamSettings.revealAt }).from(jamSettings).where(and(eq(jamSettings.eventId, team.eventId), gt(jamSettings.revealAt, now))),
  ]);
  const messages = support.length ? await db.select({ id: supportMessages.id, requestId: supportMessages.requestId, body: supportMessages.body,
    at: supportMessages.createdAt, author: users.name }).from(supportMessages).innerJoin(users, eq(users.id, supportMessages.authorId))
    .where(inArray(supportMessages.requestId, support.map((entry) => entry.id))).orderBy(asc(supportMessages.createdAt)).limit(300) : [];
  const time = new Intl.DateTimeFormat("tr-TR", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" });
  const nameOf = new Map(roster.map((item) => [item.id, item.name]));
  const milestone = jam ? jam.deadline > now && { until: jam.deadline, label: "Teslime kalan süre" }
    : reveal && { until: reveal.at, label: "Temanın açıklanmasına kalan süre" };
  const open = record.status === "published" && jam && jam.deadline > now && !locked;

  function hidden(task: string) {
    return <><input type="hidden" name="task" value={task} /><input type="hidden" name="teamId" value={id} /></>;
  }
  const assignees = (current?: string | null) => <label>Sorumlu<select name="assignedTo" defaultValue={current ?? ""}>
    <option value="">Atanmadı</option>{roster.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>;

  return <Shell signedIn>
    <header className="page-mast team-mast">
      {team.logoId
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={`/api/dosya/${team.logoId}`} alt="" width={88} height={88} /> : <span className="team-badge" aria-hidden="true">{team.name.slice(0, 1).toLocaleUpperCase("tr")}</span>}
      <div><p className="kicker">Takım çalışma alanı</p><h1 className="page-title">{team.name}</h1>
        <p>{jam ? <>Tema: <strong>{jam.theme}</strong> · Son teslim {time.format(jam.deadline)}</> : "Yarışma teması henüz açıklanmadı."}</p>
        {milestone && <Countdown {...milestone} now={now} />}</div>
    </header>
    <nav className="event-nav" aria-label="Takım bölümleri"><ul>
      {[["gorevler", "Görevler"], ["teslim", "Oyun teslimi"], ["destek", "Destek"], ["gunluk", "Günlük"], ["profil", "Profil"]].map(([anchor, label]) =>
        <li key={anchor}><a href={`#${anchor}`}>{label}</a></li>)}
    </ul></nav>
    <div className="grid-cards">
      <section className="card" id="gorevler"><h2>Görevler</h2>
        {!tasks.length && <p className="muted">Henüz görev yok. İşi paylaşmak için ilk görevi ekle.</p>}
        <ul className="list">{tasks.map((task) => <li key={task.id}><strong>{task.title}</strong>
          <span className="status-pill" data-state={task.status}>{taskStatus[task.status]}</span>
          <small>{task.description}</small>
          <small>{task.assignedTo ? nameOf.get(task.assignedTo) ?? "Eski üye" : "Atanmadı"}{task.dueAt && ` · ${time.format(task.dueAt)}`}</small>
          <details><summary>Düzenle</summary><ActionForm action={workOnTeam} label="Görevi güncelle">{hidden("progress")}<input type="hidden" name="id" value={task.id} />
            <label>Durum<select name="status" defaultValue={task.status}>{Object.entries(taskStatus).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            {assignees(task.assignedTo)}
          </ActionForm></details></li>)}</ul>
        <details><summary>Yeni görev</summary><ActionForm action={workOnTeam} label="Görev ekle">{hidden("todo")}
          <label>Başlık<input name="title" maxLength={160} required /></label><label>Açıklama<textarea name="description" required /></label>
          {assignees()}<DateField name="dueAt" label="Bitiş (isteğe bağlı)" timeZone={timezone} required={false} />
        </ActionForm></details>
      </section>

      <section className="card" id="destek"><h2>Destek</h2>
        <details open={!support.length}><summary>Eğitmenlerden destek iste</summary><ActionForm action={workOnTeam} label="Talebi gönder">{hidden("support")}
          <label>Konu<input name="subject" maxLength={160} required /></label><label>Sorununu anlat<textarea name="body" required maxLength={6000} /></label>
        </ActionForm></details>
        <ul className="list">{support.map((entry) => <li key={entry.id}><strong>{entry.subject}</strong>
          <span className="status-pill" data-state={entry.status}>{supportStatus[entry.status]}</span>
          <SupportThread messages={messages.filter(({ requestId }) => requestId === entry.id)} time={time} />
          <details><summary>Yanıt yaz</summary><ActionForm action={workOnTeam} label="Gönder">{hidden("support-reply")}<input type="hidden" name="id" value={entry.id} />
            <label>Mesaj<textarea name="body" required maxLength={6000} /></label></ActionForm></details></li>)}</ul>
      </section>
    </div>

    <section className="card" id="teslim"><h2>Oyun teslimi</h2>
      {!!versions.length && <ul className="list">{versions.map((entry) => <li key={entry.id}><strong>Sürüm {entry.version} · {entry.title}</strong>
        <small>{time.format(entry.at)}{entry.artifact && <> · <a className="underline" href={playUrl(entry.id)} target="_blank" rel="noopener noreferrer">Tarayıcıda dene</a></>}</small></li>)}</ul>}
      {!open ? <p>{locked ? "Jüriye sunulacak sürüm kesinleşti. Yeni sürüm gönderilemez." : jam ? "Teslim süresi doldu." : "Teslimler tema açıklandığında başlar."}</p>
        : <UploadForm endpoint={`/api/takim/${id}/teslim`} label="Yeni sürüm gönder">
          <p className="muted">Her gönderim yeni bir sürüm oluşturur, önceki sürümler silinmez.</p>
          <div className="grid-cards">
            <label>Oyun adı<input name="title" maxLength={160} defaultValue={versions[0]?.title} required /></label>
            <label>Tür<input name="genre" maxLength={160} required /></label><label>Motor<input name="engine" maxLength={160} required /></label>
            <label>Teknolojiler<input name="technologies" placeholder="C#, Blender, Aseprite" maxLength={600} /></label>
          </div>
          <label>Açıklama<textarea name="description" maxLength={6000} required /></label><label>Oynanış talimatları<textarea name="instructions" maxLength={6000} required /></label>
          <label>HTML5 oyun paketi<input type="file" name="package" accept=".zip,application/zip" aria-describedby="paket-kural" /></label>
          <p id="paket-kural" className="muted">Kökünde index.html bulunan, en fazla 25 MB ZIP. Paket yoksa GitHub veya indirme bağlantısı ekle.</p>
          <div className="grid-cards">
            <label>Kapak görseli<input type="file" name="cover" accept="image/png,image/jpeg,image/webp" /></label>
            <label>Ekran görüntüleri (en fazla 5)<input type="file" name="screenshots" accept="image/png,image/jpeg,image/webp" multiple /></label>
            <label>GitHub<input type="url" name="githubUrl" placeholder="https://" defaultValue={team.githubUrl ?? ""} /></label>
            <label>İndirme bağlantısı<input type="url" name="downloadUrl" placeholder="https://" /></label>
            <label>Tanıtım videosu<input type="url" name="videoUrl" placeholder="https://" /></label>
          </div>
          <fieldset className="rows-editor"><legend>Üyelerin görevleri</legend><div className="grid-cards">{roster.map((item) =>
            <label key={item.id}>{item.name}<input name={`role.${item.id}`} defaultValue={item.role ?? ""} placeholder="Örn. Oynanış programlama" maxLength={100} /></label>)}</div></fieldset>
        </UploadForm>}
    </section>

    <div className="grid-cards">
      <section className="card" id="gunluk"><h2>Geliştirme günlüğü</h2>
        <details><summary>Yeni kayıt</summary><ActionForm action={workOnTeam} label="Günlüğe ekle">{hidden("devlog")}
          <label>Başlık<input name="title" maxLength={160} required /></label><label>İçerik<textarea name="body" required /></label>
        </ActionForm></details>
        {!logs.length && <p className="muted">İlk ilerleme notunu ekle.</p>}
        <ul className="list">{logs.map((log) => <li key={log.id}><strong>{log.title}</strong><p className="whitespace-pre-wrap">{log.body}</p>
          <small>{nameOf.get(log.authorId) ?? "Eski üye"} · {time.format(log.createdAt)}</small></li>)}</ul>
      </section>
      <section className="card" id="profil"><h2>Takım profili</h2><ul className="list">{roster.map((item) => <li key={item.id}>{item.name}{item.role && <small>{item.role}</small>}</li>)}</ul>
        <ActionForm action={workOnTeam} label="Profili kaydet">{hidden("profile")}
          <label>Takım adı<input name="name" defaultValue={team.name} maxLength={160} required /></label>
          <label>Açıklama<textarea name="description" defaultValue={team.description ?? ""} required /></label>
          <label>GitHub bağlantısı<input type="url" name="githubUrl" defaultValue={team.githubUrl ?? ""} /></label>
          <label>Logo<input type="file" name="logo" accept="image/png,image/jpeg,image/webp" /></label>
        </ActionForm>
      </section>
    </div>
  </Shell>;
}
