import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "../../../components/shell";
import { getDb } from "../../../db/client";
import { attendance, eventRuleVersions, events, trainingSessions } from "../../../db/schema";
import { getActor } from "../../../modules/identity/access";

const statuses = { present: "Katıldın", late: "Geç katıldın", excused: "Mazeretli", absent: "Katılmadın" };

export default async function MyTraining() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const ids = actor.roles.filter(({ role }) => role === "participant").map(({ eventId }) => eventId);
  const db = getDb();
  const rows = ids.length ? await db.select({
    id: trainingSessions.id, title: trainingSessions.title, event: events.title, eventId: events.id,
    startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt, location: trainingSessions.location,
    status: attendance.status, timezone: events.timezone,
  }).from(trainingSessions).innerJoin(events, eq(events.id, trainingSessions.eventId))
    .leftJoin(attendance, and(eq(attendance.sessionId, trainingSessions.id), eq(attendance.userId, actor.userId)))
    .where(inArray(trainingSessions.eventId, ids)).orderBy(asc(trainingSessions.startsAt)) : [];
  const rules = ids.length ? await db.select({ eventId: eventRuleVersions.eventId, threshold: eventRuleVersions.attendanceThreshold })
    .from(eventRuleVersions).where(and(inArray(eventRuleVersions.eventId, ids), isNotNull(eventRuleVersions.publishedAt)))
    .orderBy(eventRuleVersions.eventId, eventRuleVersions.version) : [];
  const thresholds = new Map(rules.map(({ eventId, threshold }) => [eventId, threshold]));
  const now = new Date();
  const clock = (date: Date, timeZone: string) => date.toLocaleTimeString("tr-TR", { timeZone, hour: "2-digit", minute: "2-digit" });
  return <Shell signedIn><h1 className="page-title">Eğitimlerim</h1>
    {!rows.length && <p>Henüz planlanmış eğitim yok.</p>}
    <div className="stack">{[...new Set(rows.map(({ eventId }) => eventId))].map((id) => {
      const sessions = rows.filter(({ eventId }) => eventId === id);
      const completed = sessions.filter(({ endsAt }) => endsAt <= new Date());
      const attended = completed.filter(({ status }) => status === "present" || status === "late").length;
      const ratio = completed.length ? Math.round(attended * 100 / completed.length) : null;
      return <section key={id} className="card"><h2>{sessions[0].event}</h2>
        {ratio !== null && <p>Devam oranı %{ratio}{thresholds.has(id) && ` · Etkinlik eşiği %${Number(thresholds.get(id))}`}</p>}
        {[...Map.groupBy(sessions, ({ startsAt, timezone }) => startsAt.toLocaleDateString("tr-TR", { timeZone: timezone, day: "numeric", month: "long", weekday: "long" }))].map(([date, items]) =>
          <div className="calendar-day" key={date}><h3>{date}</h3><ul className="list">{items.map((session) => <li key={session.id}>
            <Link className="underline" href={`/panel/egitimler/${session.id}`}>{session.title}</Link>
            {session.endsAt <= now ? <> <span className="status-pill" data-state={session.status ?? "absent"}>{statuses[session.status ?? "absent"]}</span></> : session.startsAt <= now && <> <span className="status-pill" data-state="in_progress">Şimdi</span></>}
            <small>{clock(session.startsAt, session.timezone)}–{clock(session.endsAt, session.timezone)} · {session.location}</small></li>)}</ul></div>)}
      </section>;
    })}</div>
  </Shell>;
}
