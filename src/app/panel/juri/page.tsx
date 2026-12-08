import { and, eq, inArray, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ActionForm } from "../../../components/action-form";
import { Shell } from "../../../components/shell";
import { getDb } from "../../../db/client";
import { eventRoles, juryAssignments, juryCriteria, juryReviews, juryScores, jurySelections, submissions } from "../../../db/schema";
import { getActor } from "../../../modules/identity/access";
import { scoreGame } from "../../../modules/jam/jury";

export default async function JuryPage() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const db = getDb();
  const assigned = await db.select({ id: juryAssignments.id, rubricId: juryAssignments.rubricId, title: submissions.title,
    description: submissions.description, version: submissions.version, reviewId: juryReviews.id,
    final: juryReviews.finalizedAt, feedback: juryReviews.feedback,
  }).from(juryAssignments).innerJoin(eventRoles, and(eq(eventRoles.userId, actor.userId), eq(eventRoles.eventId, juryAssignments.eventId)))
    .innerJoin(jurySelections, eq(jurySelections.id, juryAssignments.selectionId)).innerJoin(submissions, eq(submissions.id, jurySelections.submissionId))
    .leftJoin(juryReviews, eq(juryReviews.assignmentId, juryAssignments.id)).where(and(eq(juryAssignments.jurorId, actor.userId),
      eq(eventRoles.role, "juror"), isNull(eventRoles.revokedAt))).limit(100);
  const reviewIds = assigned.flatMap(({ reviewId }) => reviewId ? [reviewId] : []);
  const [criteria, scores] = await Promise.all([
    assigned.length ? db.select().from(juryCriteria).where(inArray(juryCriteria.rubricId, assigned.map(({ rubricId }) => rubricId))) : [],
    reviewIds.length ? db.select().from(juryScores).where(inArray(juryScores.reviewId, reviewIds)) : [],
  ]);
  return <Shell signedIn><h1 className="page-title">Jüri değerlendirmeleri</h1>
    {!assigned.length && <p>Atanmış inceleme bulunamadı.</p>}
    <div className="stack">{assigned.map((entry) => <section key={entry.id} className="card">
      <h2>{entry.title} · Sürüm {entry.version}</h2><p>{entry.description}</p>
      {entry.final ? <p>Değerlendirme kesinleşti.</p> : <ActionForm action={scoreGame} label="Değerlendirmeyi kaydet">
        <input name="id" type="hidden" value={entry.id} />
        {criteria.filter(({ rubricId }) => rubricId === entry.rubricId).map((criterion) => <label key={criterion.id}>
          {criterion.label} · %{Number(criterion.weight)}
          <input type="number" step=".0001" name={`score.${criterion.id}`} min={Number(criterion.minScore)} max={Number(criterion.maxScore)}
            defaultValue={scores.find(({ reviewId, criterionId }) => reviewId === entry.reviewId && criterionId === criterion.id)?.score} />
        </label>)}
        <label>Geri bildirim<textarea name="feedback" defaultValue={entry.feedback ?? ""} /></label>
        <label>Kayıt türü<select name="mode"><option value="draft">Taslak</option><option value="final">Kesinleştir</option></select></label>
      </ActionForm>}
    </section>)}</div>
  </Shell>;
}
