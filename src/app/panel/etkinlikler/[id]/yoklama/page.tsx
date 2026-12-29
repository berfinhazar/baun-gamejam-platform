import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import QRCode from "qrcode";
import { ActionForm } from "../../../../../components/action-form";
import { EventNav } from "../../../../../components/event-nav";
import { ScopeFields } from "../../../../../components/scope-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { attendance, attendanceChanges, attendanceWindows, trainingSessions, users } from "../../../../../db/schema";
import { organizerPage } from "../../../../../modules/events/guard";
import { operate } from "../../../../../modules/operations/actions";
import { attendanceUrl } from "../../../../../modules/operations/service";
import { attendanceRatio, attendanceSummary, belowThreshold } from "../../../../../modules/training/attendance";

const statuses: Record<string, string> = { present: "Katıldı", late: "Geç katıldı", excused: "Mazeretli", absent: "Katılmadı", unrecorded: "Kayıt yok" };

export default async function AttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id, event } = await organizerPage(params);
  const db = getDb();
  const now = new Date();
  const student = alias(users, "student");
  const [sessions, windows, people, changes] = await Promise.all([
    db.select().from(trainingSessions).where(eq(trainingSessions.eventId, id)).orderBy(asc(trainingSessions.startsAt)).limit(100),
    db.select({ id: attendanceWindows.id, expiresAt: attendanceWindows.expiresAt, title: trainingSessions.title }).from(attendanceWindows)
      .innerJoin(trainingSessions, eq(trainingSessions.id, attendanceWindows.sessionId))
      .where(and(eq(attendanceWindows.eventId, id), gt(attendanceWindows.expiresAt, now), isNull(attendanceWindows.revokedAt))).limit(10),
    attendanceSummary(db, id, now),
    db.select({ id: attendanceChanges.id, at: attendanceChanges.changedAt, before: attendanceChanges.previousStatus, after: attendanceChanges.newStatus, reason: attendanceChanges.reason,
      student: student.name, actor: users.name, session: trainingSessions.title }).from(attendanceChanges)
      .innerJoin(attendance, eq(attendance.id, attendanceChanges.attendanceId)).innerJoin(student, eq(student.id, attendance.userId))
      .innerJoin(users, eq(users.id, attendanceChanges.actorId)).innerJoin(trainingSessions, eq(trainingSessions.id, attendance.sessionId))
      .where(eq(attendanceChanges.eventId, id)).orderBy(desc(attendanceChanges.changedAt)).limit(50),
  ]);
  const codes = await Promise.all(windows.map(async (window) => {
    const url = attendanceUrl(window.id).toString();
    return { ...window, url, image: await QRCode.toDataURL(url, { width: 440 }) };
  }));
  const risky = people.filter(belowThreshold);
  const time = (date: Date) => date.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "short", timeStyle: "short" });
  const select = (list: typeof sessions) => <label>Eğitim<select name="sessionId" required>{list.map((session) => <option key={session.id} value={session.id}>{session.title} · {time(session.startsAt)}</option>)}</select></label>;
  const upcoming = sessions.filter(({ endsAt }) => endsAt > now);

  return <Shell signedIn><h1 className="page-title">Devam ve yoklama</h1><EventNav id={id} current="/yoklama" />
    {!!codes.length && <section className="card"><h2>Açık yoklamalar</h2><div className="grid-cards">{codes.map((code) => <figure key={code.id} className="form">
      {/* Kod, imzalı yoklama bağlantısından sunucuda üretilir. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img width={220} height={220} src={code.image} alt={`${code.title} yoklaması için QR kod`} />
      <figcaption><strong>{code.title}</strong><br />{time(code.expiresAt)} saatine kadar geçerli · <a className="underline" href={code.url}>Yoklama bağlantısı</a></figcaption>
    </figure>)}</div></section>}
    <section className="card"><h2>Katılımcı devamı</h2>
      {!people.length ? <p className="muted">Henüz katılımcı yok.</p> : <>
        <p>{people[0].total ? `${people[0].total} eğitim tamamlandı. ${risky.length ? `${risky.length} katılımcı %${people[0].threshold} eşiğinin altında.` : "Eşiğin altında katılımcı yok."}` : "Tamamlanan eğitim olmadığı için oran hesaplanmadı."}</p>
        <table aria-label="Katılımcı devam oranları"><thead><tr><th scope="col">Katılımcı</th><th scope="col">Oran</th><th scope="col">Katıldı</th><th scope="col">Geç</th><th scope="col">Mazeretli</th><th scope="col">Yok</th><th scope="col">Durum</th></tr></thead>
          <tbody>{[...people].sort((a, b) => Number(belowThreshold(b)) - Number(belowThreshold(a))).map((row) => <tr key={row.id}>
            <td>{row.name}</td><td>{attendanceRatio(row) === null ? "—" : `%${String(attendanceRatio(row)).replace(".", ",")}`}</td>
            <td>{row.attended - row.late}</td><td>{row.late}</td><td>{row.excused}</td><td>{row.absent}</td>
            <td><span className="status-pill" data-state={belowThreshold(row) ? "absent" : "present"}>{belowThreshold(row) ? "Riskli" : "Uygun"}</span></td></tr>)}</tbody></table>
        <p className="muted">Geç katılım devama sayılır, mazeretli katılmama sayılmaz. Eşiğin altına düşenlere eğitim bitince uyarı gider.</p></>}
    </section>
    <div className="grid-cards">
      {!!upcoming.length && <section className="card"><h2>QR yoklaması aç</h2><ActionForm action={operate} label="Yoklamayı aç"><ScopeFields eventId={id} task="attendance-window" />{select(upcoming)}
        <label>Süre (dakika)<input type="number" min={1} max={180} name="minutes" defaultValue={15} required /></label></ActionForm>
        <p className="muted">Aynı eğitimin önceki kodu geçersiz olur.</p></section>}
      {!!sessions.length && !!people.length && <section className="card"><h2>Kaydı düzelt</h2><ActionForm action={operate} label="Düzeltmeyi kaydet"><ScopeFields eventId={id} task="attendance-manual" />{select(sessions)}
        <label>Katılımcı<select name="email">{people.map((row) => <option key={row.id} value={row.email}>{row.name}</option>)}</select></label>
        <label>Durum<select name="status">{Object.entries(statuses).filter(([key]) => key !== "unrecorded").map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Gerekçe<input name="reason" maxLength={180} required /></label></ActionForm></section>}
    </div>
    {!!changes.length && <section className="card"><h2>Düzeltme geçmişi</h2><ul className="list">{changes.map((row) => <li key={row.id}>
      {row.student} · {row.session} · {statuses[row.before] ?? row.before} yerine {statuses[row.after]}<small>{time(row.at)} · {row.actor} · {row.reason}</small></li>)}</ul></section>}
  </Shell>;
}
