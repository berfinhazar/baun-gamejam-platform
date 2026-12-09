import { asc, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "../../../../../components/action-form";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { payouts, trainingAssignments, trainingSessions, users } from "../../../../../db/schema";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";
import { manageTraining } from "../../../../../modules/training/actions";

export default async function TrainingAdmin({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();
  const db = getDb();
  const [sessions, assignments, versions] = await Promise.all([
    db.select().from(trainingSessions).where(eq(trainingSessions.eventId, id)).orderBy(asc(trainingSessions.startsAt)).limit(100),
    db.select({ id: trainingAssignments.id, sessionId: trainingAssignments.sessionId, role: trainingAssignments.role, name: users.name })
      .from(trainingAssignments).innerJoin(users, eq(users.id, trainingAssignments.instructorId)).where(eq(trainingAssignments.eventId, id)),
    db.select().from(payouts).where(eq(payouts.eventId, id)).orderBy(desc(payouts.version)),
  ]);
  function scope(operation: string) {
    return <><input name="eventId" type="hidden" value={id} /><input name="operation" type="hidden" value={operation} /></>;
  }
  return <Shell signedIn><h1 className="page-title">Eğitmen atamaları ve hakedişler</h1>
    {!sessions.length && <p>Önce organizasyon araçlarından eğitim planla.</p>}
    <div className="stack">{sessions.map((session) => <section key={session.id} className="card">
      <h2>{session.title}</h2>
      <p>Planlanan {session.plannedMinutes} dk · Gerçekleşen {session.actualMinutes ?? "—"} dk</p>
      <div className="grid-cards">
        <ActionForm action={manageTraining} label="Eğitmen ata">{scope("assign")}<input type="hidden" name="sessionId" value={session.id} />
          <label>Hesap e-postası<input name="email" type="email" required /></label>
          <label>Görev<select name="role"><option value="instructor">Eğitmen</option><option value="assistant">Yardımcı eğitmen</option></select></label>
        </ActionForm>
        <ActionForm action={manageTraining} label="Gerçekleşen süreyi kaydet">{scope("actual")}<input type="hidden" name="sessionId" value={session.id} />
          <label>Dakika<input type="number" name="minutes" min={0} defaultValue={session.actualMinutes ?? undefined} required /></label>
        </ActionForm>
      </div>
      <ul className="list">{assignments.filter((item) => item.sessionId === session.id).map((assignment) => {
        const history = versions.filter((item) => item.assignmentId === assignment.id);
        const latest = history[0];
        return <li key={assignment.id}>
          <h3 className="section-title">{assignment.name} · {assignment.role === "instructor" ? "Eğitmen" : "Yardımcı eğitmen"}</h3>
          <ul className="list">{history.map((item) => <li key={item.id}>v{item.version} · {item.approvedMinutes} dk · {String(item.amountMinor)} {item.currency} alt birim · {item.status === "paid" ? "Ödendi" : item.id === latest.id ? "Onaylandı" : "Önceki onay"}</li>)}</ul>
          {latest?.status !== "paid" && <div className="grid-cards">
            <ActionForm action={manageTraining} label="Tarifeyi ekle">{scope("rate")}<input name="assignmentId" type="hidden" value={assignment.id} />
              <label>Saatlik ücret (alt birim)<input name="rate" inputMode="numeric" required /></label>
              <label>Para birimi<input name="currency" placeholder="TRY" maxLength={3} required /></label>
              <label>Geçerlilik başlangıcı (ISO)<input name="effectiveAt" defaultValue={session.startsAt.toISOString()} required /></label>
            </ActionForm>
            <ActionForm action={manageTraining} label={latest ? "Düzeltilen hakedişi onayla" : "Hakedişi onayla"} confirm="Hakediş onaylansın mı?">
              {scope("approve")}<input name="assignmentId" type="hidden" value={assignment.id} />
              <label>Düzeltme gerekçesi<input name="reason" required={Boolean(latest)} /></label>
            </ActionForm>
            {latest?.status === "approved" && <ActionForm action={manageTraining} label="Ödendi olarak kaydet" confirm="Ödeme kayda ve etkinlik bütçesine işlensin mi?">
              {scope("paid")}<input name="assignmentId" type="hidden" value={assignment.id} /><input name="payoutId" type="hidden" value={latest.id} />
              <label>Ödeme açıklaması<input name="note" /></label>
            </ActionForm>}
          </div>}
        </li>;
      })}</ul>
    </section>)}</div>
  </Shell>;
}
