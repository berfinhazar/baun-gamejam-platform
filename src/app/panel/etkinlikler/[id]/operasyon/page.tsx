import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { z } from "zod";
import { ActionForm } from "../../../../../components/action-form";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { attendanceWindows, budgetCategories, budgetEntries, budgets, eventCategories, events, jamSettings, teamGenerations, teamMembers, teams, trainingSessions, users } from "../../../../../db/schema";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";
import { finalizeTeams, operate, prepareTeams } from "../../../../../modules/operations/actions";
import { attendanceUrl } from "../../../../../modules/operations/service";

export default async function OperationsPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();

  const db = getDb();
  const [[event], sessions, windows, categories, [preview], [jam], [budget], entries] = await Promise.all([
    db.select().from(events).where(eq(events.id, id)),
    db.select().from(trainingSessions).where(eq(trainingSessions.eventId, id)).orderBy(asc(trainingSessions.startsAt)).limit(100),
    db.select().from(attendanceWindows).where(and(eq(attendanceWindows.eventId, id), gt(attendanceWindows.expiresAt, new Date()), isNull(attendanceWindows.revokedAt))).limit(30),
    db.select().from(eventCategories).where(eq(eventCategories.eventId, id)),
    db.select().from(teamGenerations).where(and(eq(teamGenerations.eventId, id), eq(teamGenerations.state, "preview"))).limit(1),
    db.select().from(jamSettings).where(eq(jamSettings.eventId, id)),
    db.select().from(budgets).where(eq(budgets.eventId, id)),
    db.select({ id: budgetEntries.id, description: budgetEntries.description, amount: budgetEntries.amountMinor, direction: budgetCategories.direction })
      .from(budgetEntries).innerJoin(budgetCategories, eq(budgetCategories.id, budgetEntries.categoryId)).where(eq(budgetEntries.eventId, id)).orderBy(desc(budgetEntries.bookedAt)).limit(30),
  ]);
  if (!event) notFound();
  const roster = preview ? await db.select({ team: teams.name, name: users.name }).from(teams)
    .innerJoin(teamMembers, eq(teamMembers.teamId, teams.id)).innerJoin(users, eq(users.id, teamMembers.userId))
    .where(eq(teams.generationId, preview.id)).orderBy(asc(teams.name), asc(users.name)) : [];
  const total = entries.reduce((value, entry) => value + (entry.direction === "income" ? entry.amount : -entry.amount), 0n);
  function hidden(task: string) {
    return <><input type="hidden" name="eventId" value={id} /><input type="hidden" name="task" value={task} /></>;
  }
  function timestamp(name: string, label: string, value?: Date) {
    return <label>{label} (ISO, saat dilimiyle)<input name={name} defaultValue={value?.toISOString()} required placeholder="2027-01-01T15:00:00+03:00" /></label>;
  }
  const sessionSelect = <label>Eğitim<select name="sessionId" required>{sessions.map((session) => <option key={session.id} value={session.id}>{session.title}</option>)}</select></label>;
  return <Shell signedIn>
    <h1 className="page-title">{event.title} · Organizasyon</h1>
    <p className="form"><Link className="button button-secondary" href={`/panel/etkinlikler/${id}/teslimler`}>Oyun teslimleri</Link><Link className="button button-secondary" href={`/panel/etkinlikler/${id}/egitim`}>Eğitmen ve hakediş</Link><Link className="button button-secondary" href={`/panel/etkinlikler/${id}/belgeler`}>Sertifikalar</Link><Link className="button button-secondary" href={`/panel/etkinlikler/${id}/juri`}>Jüri ve sonuçlar</Link><a className="button button-secondary" href={`/api/rapor/${id}`}>CSV raporu indir</a></p>
    <div className="grid-cards">
      <section className="card"><h2>Eğitim planla</h2>
        <ActionForm action={operate} label="Oturum ekle">{hidden("training")}
          <label>Başlık<input name="title" required /></label><label>Konum<input name="location" required /></label>
          <label>Açıklama<textarea name="description" /></label>{timestamp("startsAt", "Başlangıç")}{timestamp("endsAt", "Bitiş")}
        </ActionForm>
        <ul className="list">{sessions.map((session) => <li key={session.id}>{session.title} · {session.plannedMinutes} dk</li>)}</ul>
      </section>
      {!!sessions.length && <section className="card"><h2>Yoklama</h2>
        <ActionForm action={operate} label="QR yoklamasını aç">{hidden("attendance-window")}{sessionSelect}
          <label>Süre (dakika)<input type="number" min={1} max={180} name="minutes" required /></label>
        </ActionForm>
        {await Promise.all(windows.map(async ({ id: windowId, expiresAt }) => {
          const url = attendanceUrl(windowId).toString();
          return <figure key={windowId} className="form">
            {/* QR code is generated from the signed local URL. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img width={176} height={176} src={await QRCode.toDataURL(url, { width: 176 })} alt="Yoklama bağlantısı için QR kod" />
            <figcaption><a className="underline" href={url}>Yoklama bağlantısı</a> · {expiresAt.toLocaleString("tr", { timeZone: event.timezone })}</figcaption>
          </figure>;
        }))}
        <ActionForm action={operate} label="Manuel yoklamayı kaydet">{hidden("attendance-manual")}{sessionSelect}
          <label>Katılımcı e-postası<input type="email" name="email" required /></label>
          <label>Durum<select name="status"><option value="present">Katıldı</option><option value="late">Geç katıldı</option><option value="excused">Mazeretli</option><option value="absent">Katılmadı</option></select></label>
          <label>Gerekçe<input name="reason" required /></label>
        </ActionForm>
      </section>}
      <section className="card"><h2>Takım oluşturma</h2>
        <ul className="list">{categories.map((category) => <li key={category.id}><strong>{category.label}</strong><small>{category.id}</small></li>)}</ul>
        <ActionForm action={prepareTeams} label="Dağılımı ön izle"><input type="hidden" name="eventId" value={id} />
          <label>Takım sayısı<input name="teamCount" type="number" min={1} max={100} required /></label>
          <label>Takım başına kategori dağılımı (JSON)<textarea name="requirements" required defaultValue={JSON.stringify(categories.map(({ id: categoryId }) => ({ categoryId, quantity: 1 })), null, 2)} /></label>
        </ActionForm>
        {preview && <><ul className="list">{roster.map((item, index) => <li key={index}>{item.team} · {item.name}</li>)}</ul>
          <ActionForm action={finalizeTeams} label="Takımları yayınla" confirm="Aktif takım üyelikleri bu dağılımla güncellensin mi?">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="generationId" value={preview.id} />
          </ActionForm></>}
      </section>
      <section className="card"><h2>Yarışma takvimi ve teması</h2>
        <ActionForm action={operate} label="Yarışmayı kaydet">{hidden("jam")}
          <label>Yarışma teması<input name="theme" required defaultValue={jam?.theme} /></label>
          <label>Kurallar<textarea name="rules" defaultValue={jam?.rules} /></label>
          {timestamp("revealAt", "Tema açıklama", jam?.revealAt)}{timestamp("deadline", "Teslim sonu", jam?.deadline)}
          <label>Süre uzatma gerekçesi<input name="reason" /></label>
        </ActionForm>
      </section>
      <section className="card"><h2>Halk oylaması</h2><ActionForm action={operate} label="Oylama kategorisi ekle">{hidden("award")}
        <label>Kategori adı<input name="name" required /></label>{timestamp("publicVoteStartsAt", "Başlangıç")}
        {timestamp("publicVoteEndsAt", "Bitiş")}{timestamp("resultsAt", "Sonuç açıklama")}
      </ActionForm></section>
      <section className="card"><h2>Etkinlik duyurusu</h2>
        <ActionForm action={operate} label="Duyuruyu zamanla">{hidden("announcement")}
          <label>Başlık<input name="title" required /></label><label>İçerik<textarea name="body" required /></label>{timestamp("publishAt", "Yayın zamanı")}
        </ActionForm>
      </section>
      <section className="card"><h2>Etkinlik rolü</h2>
        <ActionForm action={operate} label="Rolü güncelle">{hidden("role")}
          <label>Hesap e-postası<input name="email" type="email" required /></label>
          <label>Rol<select name="role"><option value="organizer">Organizatör</option><option value="instructor">Eğitmen</option><option value="assistant">Yardımcı eğitmen</option><option value="juror">Jüri</option><option value="participant">Katılımcı</option><option value="applicant">Başvuru sahibi</option></select></label>
          <label>İşlem<select name="operation"><option value="grant">Ata</option><option value="revoke">Kaldır</option></select></label>
        </ActionForm>
      </section>
      <section className="card"><h2>Sponsor</h2>
        <ActionForm action={operate} label="Sponsor kaydet">{hidden("sponsor")}
          <label>Ad<input name="name" required /></label><label>Kategori<input name="category" required /></label>
          <label>Nakdi destek (küçük para birimi)<input name="cashMinor" inputMode="numeric" required /></label>
          <label>Para birimi<input name="currency" placeholder="TRY" maxLength={3} required /></label>
          <label>Ayni destek<textarea name="inKindDescription" /></label>
        </ActionForm>
      </section>
      <section className="card"><h2>Bütçe</h2>
        {budget && <p>Planlanan · {String(budget.plannedMinor)} {budget.currency} alt birim<br />Son {entries.length} işlemin neti · {String(total)}</p>}
        <ActionForm action={operate} label="Bütçe kaydet">{hidden("budget")}
          <label>Para birimi<input name="currency" defaultValue={budget?.currency} placeholder="TRY" maxLength={3} required /></label>
          <label>Planlanan bütçe (alt birim)<input name="plannedMinor" inputMode="numeric" defaultValue={budget?.plannedMinor.toString()} required /></label>
        </ActionForm>
        {budget && <ActionForm action={operate} label="Gelir veya gider ekle">{hidden("entry")}
          <label>Kategori<input name="label" required /></label><label>Açıklama<input name="description" required /></label>
          <label>Yön<select name="direction"><option value="income">Gelir</option><option value="expense">Gider</option></select></label>
          <label>Tutar (alt birim)<input name="amountMinor" inputMode="numeric" required /></label>{timestamp("bookedAt", "İşlem zamanı")}
        </ActionForm>}
      </section>
    </div>
  </Shell>;
}
