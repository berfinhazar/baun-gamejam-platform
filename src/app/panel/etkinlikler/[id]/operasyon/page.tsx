import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { ActionForm } from "../../../../../components/action-form";
import { DateField } from "../../../../../components/date-field";
import { EventNav } from "../../../../../components/event-nav";
import { ScopeFields } from "../../../../../components/scope-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { budgetCategories, budgetEntries, budgets, eventRoles, jamDeadlineChanges, jamSettings, sponsors, users } from "../../../../../db/schema";
import { organizerPage } from "../../../../../modules/events/guard";
import { formatMoney, plainMoney } from "../../../../../modules/events/money";
import { operate } from "../../../../../modules/operations/actions";

const roleNames = { organizer: "Organizatör", instructor: "Eğitmen", assistant: "Yardımcı eğitmen", juror: "Jüri", participant: "Katılımcı", applicant: "Başvuru sahibi" };

export default async function OperationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id, event } = await organizerPage(params);
  const db = getDb();
  const [[jam], extensions, [budget], totals, entries, partners, staff] = await Promise.all([
    db.select().from(jamSettings).where(eq(jamSettings.eventId, id)),
    db.select().from(jamDeadlineChanges).where(eq(jamDeadlineChanges.eventId, id)).limit(20),
    db.select().from(budgets).where(eq(budgets.eventId, id)),
    db.select({ direction: budgetCategories.direction, total: sql<string>`sum(${budgetEntries.amountMinor})::text` }).from(budgetEntries)
      .innerJoin(budgetCategories, eq(budgetCategories.id, budgetEntries.categoryId)).where(eq(budgetEntries.eventId, id)).groupBy(budgetCategories.direction),
    db.select({ id: budgetEntries.id, description: budgetEntries.description, amount: budgetEntries.amountMinor, direction: budgetCategories.direction, label: budgetCategories.label })
      .from(budgetEntries).innerJoin(budgetCategories, eq(budgetCategories.id, budgetEntries.categoryId)).where(eq(budgetEntries.eventId, id)).orderBy(desc(budgetEntries.bookedAt)).limit(30),
    db.select().from(sponsors).where(eq(sponsors.eventId, id)).orderBy(asc(sponsors.name)),
    db.select({ id: eventRoles.id, role: eventRoles.role, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, id), isNull(eventRoles.revokedAt), sql`${eventRoles.role} not in ('participant', 'applicant')`)).orderBy(asc(eventRoles.role), asc(users.name)),
  ]);
  const sum = (direction: string) => BigInt(totals.find((row) => row.direction === direction)?.total ?? 0);
  const time = (date: Date) => date.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "medium", timeStyle: "short" });
  const scope = (task: string) => <ScopeFields eventId={id} task={task} />;
  const amount = (name: string, label: string, value?: bigint) =>
    <label>{label}<input name={name} inputMode="decimal" pattern="\d{1,13}([.,]\d{1,2})?" title="Örneğin 1250,50" placeholder="1250,50" defaultValue={value === undefined ? undefined : plainMoney(value)} required /></label>;
  const denomination = <label>Para birimi<input name="currency" defaultValue={budget?.currency ?? "TRY"} pattern="[A-Z]{3}" title="Üç büyük harf" maxLength={3} required /></label>;

  return <Shell signedIn>
    <h1 className="page-title">Organizasyon</h1><EventNav id={id} current="/operasyon" />
    <div className="grid-cards">
      <section className="card"><h2>Yarışma takvimi ve teması</h2>
        <p className="muted">Tema, açıklama zamanından önce yalnızca organizatörlere görünür.</p>
        <ActionForm action={operate} label="Yarışmayı kaydet">{scope("jam")}
          <label>Yarışma teması<input name="theme" required defaultValue={jam?.theme} /></label>
          <label>Kurallar<textarea name="rules" defaultValue={jam?.rules} /></label>
          <DateField name="revealAt" label="Tema açıklama" value={jam?.revealAt} timeZone={event.timezone} />
          <DateField name="deadline" label="Teslim sonu" value={jam?.deadline} timeZone={event.timezone} />
          <label>Süre uzatma gerekçesi<input name="reason" /></label>
        </ActionForm>
        {!!extensions.length && <ul className="list">{extensions.map((row) => <li key={row.id}>{time(row.previousDeadline)} yerine {time(row.newDeadline)}<small>{row.reason}</small></li>)}</ul>}
      </section>
      <section className="card"><h2>Etkinlik rolleri</h2>
        <ActionForm action={operate} label="Rolü güncelle">{scope("role")}
          <label>Hesap e-postası<input name="email" type="email" required /></label>
          <label>Rol<select name="role">{Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>İşlem<select name="operation"><option value="grant">Ata</option><option value="revoke">Kaldır</option></select></label>
        </ActionForm>
        <ul className="list">{staff.map((row) => <li key={row.id}>{row.name}<small>{roleNames[row.role]}</small></li>)}</ul>
      </section>
      <section className="card"><h2>Halk oylaması</h2><ActionForm action={operate} label="Oylama kategorisi ekle">{scope("award")}
        <label>Kategori adı<input name="name" required /></label><DateField name="publicVoteStartsAt" label="Başlangıç" timeZone={event.timezone} />
        <DateField name="publicVoteEndsAt" label="Bitiş" timeZone={event.timezone} /><DateField name="resultsAt" label="Sonuç açıklama" timeZone={event.timezone} />
      </ActionForm></section>
      <section className="card"><h2>Sponsorlar</h2>
        <ActionForm action={operate} label="Sponsoru kaydet">{scope("sponsor")}
          <label>Ad<input name="name" required /></label><label>Kategori<input name="category" required /></label>
          <label>Web adresi (isteğe bağlı)<input name="url" type="url" placeholder="https://" /></label>
          <label>Logo (isteğe bağlı)<input name="logo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          {amount("cashMinor", "Nakdi destek")}{denomination}
          <label>Ayni destek<textarea name="inKindDescription" /></label>
        </ActionForm>
        <ul className="list">{partners.map((row) => <li key={row.id}>{row.name}<small>{row.category} · {formatMoney(row.cashMinor, row.currency)}{row.inKindDescription && ` · ${row.inKindDescription}`}</small></li>)}</ul>
      </section>
      <section className="card"><h2>Bütçe</h2>
        {budget && <dl className="figures">
          <div><dt>Planlanan</dt><dd>{formatMoney(budget.plannedMinor, budget.currency)}</dd></div>
          <div><dt>Gelir</dt><dd>{formatMoney(sum("income"), budget.currency)}</dd></div>
          <div><dt>Gider</dt><dd>{formatMoney(sum("expense"), budget.currency)}</dd></div>
          <div><dt>Net</dt><dd>{formatMoney(sum("income") - sum("expense"), budget.currency)}</dd></div>
        </dl>}
        <ActionForm action={operate} label="Bütçeyi kaydet">{scope("budget")}{amount("plannedMinor", "Planlanan bütçe", budget?.plannedMinor)}{denomination}</ActionForm>
      </section>
      {budget && <section className="card"><h2>Gelir ve gider</h2>
        <ActionForm action={operate} label="Kaydı ekle">{scope("entry")}
          <label>Yön<select name="direction"><option value="income">Gelir</option><option value="expense">Gider</option></select></label>
          <label>Kategori<input name="label" required /></label><label>Açıklama<input name="description" required /></label>
          {amount("amountMinor", "Tutar")}<DateField name="bookedAt" label="İşlem zamanı" value={new Date()} timeZone={event.timezone} />
        </ActionForm>
        <ul className="list">{entries.map((row) => <li key={row.id}>{row.direction === "income" ? "Gelir" : "Gider"} · {formatMoney(row.amount, budget.currency)}<small>{row.label} · {row.description}</small></li>)}</ul>
      </section>}
    </div>
  </Shell>;
}
