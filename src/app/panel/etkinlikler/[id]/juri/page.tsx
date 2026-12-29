import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "../../../../../components/action-form";
import { DateField } from "../../../../../components/date-field";
import { EventNav } from "../../../../../components/event-nav";
import { RowsEditor } from "../../../../../components/rows-editor";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { awardCategories, awardResults, eventRoles, events, juryAssignments, juryReviews, juryRubrics, jurySelections, submissions, users } from "../../../../../db/schema";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";
import { juryAdmin } from "../../../../../modules/jam/jury";

export default async function EventJuryPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();
  const db = getDb();
  const [[event], awards, selections, rubrics, jurors, progress, sealed] = await Promise.all([
    db.select({ timezone: events.timezone }).from(events).where(eq(events.id, id)),
    db.select().from(awardCategories).where(eq(awardCategories.eventId, id)),
    db.select({ id: jurySelections.id, title: submissions.title }).from(jurySelections).innerJoin(submissions, eq(submissions.id, jurySelections.submissionId)).where(eq(jurySelections.eventId, id)),
    db.select({ id: juryRubrics.id, title: awardCategories.name }).from(juryRubrics).innerJoin(awardCategories, eq(awardCategories.id, juryRubrics.awardId)).where(eq(juryRubrics.eventId, id)),
    db.select({ email: users.email, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, id), eq(eventRoles.role, "juror"), isNull(eventRoles.revokedAt), eq(users.active, true))),
    db.select({ id: juryAssignments.id, juror: users.name, game: submissions.title, category: awardCategories.name, reviewId: juryReviews.id, final: juryReviews.finalizedAt })
      .from(juryAssignments).innerJoin(users, eq(users.id, juryAssignments.jurorId)).innerJoin(jurySelections, eq(jurySelections.id, juryAssignments.selectionId))
      .innerJoin(submissions, eq(submissions.id, jurySelections.submissionId)).innerJoin(juryRubrics, eq(juryRubrics.id, juryAssignments.rubricId))
      .innerJoin(awardCategories, eq(awardCategories.id, juryRubrics.awardId)).leftJoin(juryReviews, eq(juryReviews.assignmentId, juryAssignments.id))
      .where(eq(juryAssignments.eventId, id)).orderBy(users.name, submissions.title).limit(300),
    db.selectDistinct({ awardId: awardResults.awardId }).from(awardResults).where(eq(awardResults.eventId, id)),
  ]);
  const pending = awards.filter((award) => !sealed.some(({ awardId }) => awardId === award.id));
  const waiting = progress.filter(({ final }) => !final).length;
  function scope(operation: string) {
    return <><input name="eventId" type="hidden" value={id} /><input name="operation" type="hidden" value={operation} /></>;
  }
  return <Shell signedIn><h1 className="page-title">Jüri ve sonuçlar</h1><EventNav id={id} current="/juri" />
    <section className="card"><h2>Değerlendirme takibi</h2>
      {!progress.length ? <p className="muted">Henüz jüri ataması yok.</p> : <><p>{progress.length} atamanın {waiting} tanesi bekliyor.</p>
        <table aria-label="Jüri değerlendirme takibi"><thead><tr><th scope="col">Jüri</th><th scope="col">Oyun</th><th scope="col">Kategori</th><th scope="col">Durum</th></tr></thead>
          <tbody>{progress.map((row) => <tr key={row.id}><td>{row.juror}</td><td>{row.game}</td><td>{row.category}</td>
            <td><span className="status-pill" data-state={row.final ? "done" : row.reviewId ? "in_progress" : "open"}>{row.final ? "Kesinleşti" : row.reviewId ? "Taslak" : "Başlanmadı"}</span></td></tr>)}</tbody></table></>}
    </section>
    <div className="grid-cards">
      <section className="card"><h2>Kriter oluştur</h2><ActionForm action={juryAdmin} label="Jüri kategorisini kaydet">{scope("rubric")}
        <label>Kategori adı<input name="name" maxLength={100} required /></label>
        <DateField name="resultsAt" label="Sonuç açıklama zamanı" timeZone={event?.timezone} />
        <RowsEditor name="criteria" legend="Kriterler" addLabel="Kriter ekle" minimum={1} sumKey="weight" columns={[
          { key: "label", label: "Kriter" }, { key: "weight", label: "Ağırlık (%)", type: "number", min: 1, max: 100 },
          { key: "min", label: "En az", type: "number", min: 0, max: 1000 }, { key: "max", label: "En çok", type: "number", min: 1, max: 1000 },
        ]} blank={{ label: "", weight: 0, min: 0, max: 10 }} initial={[{ label: "Oynanış", weight: 40, min: 0, max: 10 },
          { label: "Temaya uygunluk", weight: 30, min: 0, max: 10 }, { label: "Görsel ve ses", weight: 30, min: 0, max: 10 }]} />
      </ActionForm></section>
      {!!rubrics.length && !!selections.length && <section className="card"><h2>Jüri ata</h2>
        {jurors.length ? <ActionForm action={juryAdmin} label="Atamayı kaydet">{scope("assignment")}
          <label>Jüri<select name="email">{jurors.map((row) => <option key={row.email} value={row.email}>{row.name}</option>)}</select></label>
          <label>Oyun<select name="selectionId">{selections.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
          <label>Kategori<select name="rubricId">{rubrics.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
        </ActionForm> : <p>Önce Organizasyon sayfasından bir hesaba jüri rolü ver.</p>}</section>}
      {!!pending.length && <section className="card"><h2>Sonuçları hesapla</h2><ActionForm action={juryAdmin} label="Sonuçları kesinleştir" confirm="Kategori sıralaması kesinleşsin mi? Bu işlem geri alınamaz.">{scope("results")}
        <label>Kategori<select name="awardId">{pending.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      </ActionForm><p className="muted">Eşit puanlar aynı sırayı paylaşır. Sonuçlar belirlenen zamanda yayınlanır.</p></section>}
    </div></Shell>;
}
