import { and, asc, desc, eq, isNull, or } from "drizzle-orm";
import { ActionForm } from "../../../../../components/action-form";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { eventRoles, payouts, trainingAssignments, trainingRates, trainingSessions, users } from "../../../../../db/schema";
import { DateField } from "../../../../../components/date-field";
import { EventNav } from "../../../../../components/event-nav";
import { ScopeFields } from "../../../../../components/scope-fields";
import { organizerPage } from "../../../../../modules/events/guard";
import { formatMoney } from "../../../../../modules/events/money";
import { operate } from "../../../../../modules/operations/actions";
import { manageTraining } from "../../../../../modules/training/actions";

export default async function TrainingAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id, event } = await organizerPage(params);
  const db = getDb();
  const [sessions, assignments, versions, staff, rates] = await Promise.all([
    db.select().from(trainingSessions).where(eq(trainingSessions.eventId, id)).orderBy(asc(trainingSessions.startsAt)).limit(100),
    db.select({ id: trainingAssignments.id, sessionId: trainingAssignments.sessionId, role: trainingAssignments.role, name: users.name })
      .from(trainingAssignments).innerJoin(users, eq(users.id, trainingAssignments.instructorId)).where(eq(trainingAssignments.eventId, id)),
    db.select().from(payouts).where(eq(payouts.eventId, id)).orderBy(desc(payouts.version)),
    db.selectDistinct({ email: users.email, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId)).where(and(eq(eventRoles.eventId, id),
      or(eq(eventRoles.role, "instructor"), eq(eventRoles.role, "assistant")), isNull(eventRoles.revokedAt), eq(users.active, true))).orderBy(asc(users.name)),
    db.select().from(trainingRates).where(eq(trainingRates.eventId, id)).orderBy(desc(trainingRates.effectiveAt)),
  ]);
  const now = new Date();
  const time = (date: Date) => date.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "medium", timeStyle: "short" });
  const plan = (session?: (typeof sessions)[number]) => <ActionForm action={operate} label={session ? "Programı güncelle" : "Eğitimi ekle"}><ScopeFields eventId={id} task="training" />
    {session && <input type="hidden" name="sessionId" value={session.id} />}
    <label>Başlık<input name="title" maxLength={180} defaultValue={session?.title} required /></label><label>Konum<input name="location" maxLength={180} defaultValue={session?.location} required /></label>
    <label>Açıklama<textarea name="description" defaultValue={session?.description} /></label>
    <DateField name="startsAt" label="Başlangıç" value={session?.startsAt} timeZone={event.timezone} /><DateField name="endsAt" label="Bitiş" value={session?.endsAt} timeZone={event.timezone} />
  </ActionForm>;
  function scope(operation: string) {
    return <><input name="eventId" type="hidden" value={id} /><input name="operation" type="hidden" value={operation} /></>;
  }
  return <Shell signedIn><h1 className="page-title">Eğitim ve hakediş</h1><EventNav id={id} current="/egitim" />
    <section className="card"><h2>Eğitim planla</h2>{plan()}</section>
    {!sessions.length && <p>Henüz eğitim yok.</p>}
    <div className="stack">{sessions.map((session) => <section key={session.id} className="card">
      <h2>{session.title}</h2>
      <p>{time(session.startsAt)} · {session.location}</p><p>Planlanan {session.plannedMinutes} dk · Gerçekleşen {session.actualMinutes ?? "—"} dk</p>
      {session.endsAt > now && <details><summary>Programı değiştir</summary><p className="muted">Zaman veya konum değişirse katılımcılara ve eğitmenlere bildirim gider.</p>{plan(session)}</details>}
      <div className="grid-cards">
        {!!staff.length && <ActionForm action={manageTraining} label="Eğitmen ata">{scope("assign")}<input type="hidden" name="sessionId" value={session.id} />
          <label>Kişi<select name="email">{staff.map((row) => <option key={row.email} value={row.email}>{row.name}</option>)}</select></label>
          <label>Görev<select name="role"><option value="instructor">Eğitmen</option><option value="assistant">Yardımcı eğitmen</option></select></label>
        </ActionForm>}
        {session.endsAt <= now && <ActionForm action={manageTraining} label="Gerçekleşen süreyi kaydet">{scope("actual")}<input type="hidden" name="sessionId" value={session.id} />
          <label>Dakika<input type="number" name="minutes" min={0} defaultValue={session.actualMinutes ?? session.plannedMinutes} required /></label>
        </ActionForm>}
      </div>
      <ul className="list">{assignments.filter((item) => item.sessionId === session.id).map((assignment) => {
        const history = versions.filter((item) => item.assignmentId === assignment.id);
        const latest = history[0];
        return <li key={assignment.id}>
          <h3 className="section-title">{assignment.name} · {assignment.role === "instructor" ? "Eğitmen" : "Yardımcı eğitmen"}</h3>
          <ul className="list">{history.map((item) => <li key={item.id}>v{item.version} · {item.approvedMinutes} dk · {formatMoney(item.amountMinor, item.currency)} · {item.status === "paid" ? "Ödendi" : item.id === latest.id ? "Onaylandı" : "Önceki onay"}</li>)}</ul>
          {rates.filter((rate) => rate.assignmentId === assignment.id).slice(0, 1).map((rate) => <p key={rate.id} className="muted">Son tarife saatlik {formatMoney(rate.rateMinor, rate.currency)}, {time(rate.effectiveAt)} itibarıyla</p>)}
          {latest?.status !== "paid" && <div className="grid-cards">
            <ActionForm action={manageTraining} label="Tarifeyi ekle">{scope("rate")}<input name="assignmentId" type="hidden" value={assignment.id} />
              <label>Saatlik ücret<input name="rate" inputMode="decimal" pattern="\d{1,13}([.,]\d{1,2})?" placeholder="750,00" title="Örneğin 750,00" required /></label>
              <label>Para birimi<input name="currency" defaultValue="TRY" pattern="[A-Z]{3}" maxLength={3} required /></label>
              <DateField name="effectiveAt" label="Geçerlilik başlangıcı" value={session.startsAt} timeZone={event.timezone} />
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
