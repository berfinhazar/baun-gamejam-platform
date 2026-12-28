import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "../../../components/action-form";
import { Shell } from "../../../components/shell";
import { SupportThread, supportStatus } from "../../../components/support-thread";
import { getDb } from "../../../db/client";
import { events, supportMessages, supportRequests, teams, users } from "../../../db/schema";
import { getActor } from "../../../modules/identity/access";
import { answerSupport } from "../../../modules/jam/support";

const states = ["open", "in_progress", "resolved"] as const;
const size = 15;

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ durum?: string; sayfa?: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const ids = [...new Set(actor.roles.filter(({ role }) => ["organizer", "instructor", "assistant"].includes(role)).map(({ eventId }) => eventId))];
  if (!ids.length) notFound();
  const query = await searchParams;
  const status = states.find((state) => state === query.durum);
  const page = Math.max(1, Math.min(1000, Number.parseInt(query.sayfa ?? "1", 10) || 1));
  const db = getDb();
  const scope = and(inArray(supportRequests.eventId, ids), eq(events.status, "published"));
  const [rows, totals] = await Promise.all([
    db.select({ request: supportRequests, team: teams.name, event: events.title, timezone: events.timezone, responder: users.name }).from(supportRequests)
      .innerJoin(teams, eq(teams.id, supportRequests.teamId)).innerJoin(events, eq(events.id, supportRequests.eventId))
      .leftJoin(users, eq(users.id, supportRequests.responderId))
      .where(and(scope, status ? eq(supportRequests.status, status) : undefined))
      .orderBy(asc(supportRequests.status), desc(supportRequests.createdAt), supportRequests.id).limit(size + 1).offset((page - 1) * size),
    db.select({ status: supportRequests.status, total: count() }).from(supportRequests).innerJoin(events, eq(events.id, supportRequests.eventId))
      .where(scope).groupBy(supportRequests.status),
  ]);
  const shown = rows.slice(0, size);
  const messages = shown.length ? await db.select({ id: supportMessages.id, requestId: supportMessages.requestId, body: supportMessages.body,
    at: supportMessages.createdAt, author: users.name }).from(supportMessages).innerJoin(users, eq(users.id, supportMessages.authorId))
    .where(inArray(supportMessages.requestId, shown.map(({ request }) => request.id))).orderBy(asc(supportMessages.createdAt)).limit(500) : [];
  const link = (state?: string, to = 1) => `/panel/destek?${new URLSearchParams({ ...(state ? { durum: state } : {}), ...(to > 1 ? { sayfa: String(to) } : {}) })}`;

  return <Shell signedIn><h1 className="page-title">Destek talepleri</h1>
    <nav className="event-nav" aria-label="Talep durumu"><ul>
      <li><Link href="/panel/destek" aria-current={status ? undefined : "page"}>Tümü</Link></li>
      {states.map((state) => <li key={state}><Link href={link(state)} aria-current={status === state ? "page" : undefined}>
        {supportStatus[state]} ({totals.find((row) => row.status === state)?.total ?? 0})</Link></li>)}
    </ul></nav>
    {!shown.length && <p className="card">{status ? "Bu durumda talep yok." : "Takımlardan henüz destek talebi gelmedi."}</p>}
    <div className="stack">{shown.map(({ request, team, event, timezone, responder }) => <article className="card" key={request.id}>
      <p className="kicker">{event} · {team}</p><h2>{request.subject}</h2>
      <span className="status-pill" data-state={request.status}>{supportStatus[request.status]}</span>{responder && <small className="muted"> {responder} ilgileniyor</small>}
      <SupportThread messages={messages.filter(({ requestId }) => requestId === request.id)} time={new Intl.DateTimeFormat("tr-TR", { timeZone: timezone, dateStyle: "short", timeStyle: "short" })} />
      <ActionForm action={answerSupport} label="Gönder"><input type="hidden" name="requestId" value={request.id} />
        <label>Yanıt<textarea name="body" maxLength={6000} /></label>
        <label>Durum<select name="status" defaultValue={request.status === "open" ? "in_progress" : request.status}>
          {states.map((state) => <option key={state} value={state}>{supportStatus[state]}</option>)}</select></label>
      </ActionForm>
    </article>)}</div>
    <div className="actions">{page > 1 && <Link className="button button-secondary" href={link(status, page - 1)}>Önceki</Link>}
      {rows.length > size && <Link className="button button-secondary" href={link(status, page + 1)}>Sonraki</Link>}</div>
  </Shell>;
}
