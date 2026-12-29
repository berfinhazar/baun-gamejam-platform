import { and, desc, eq, lte } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ActionForm } from "../../../components/action-form";
import { ScopeFields } from "../../../components/scope-fields";
import { Shell } from "../../../components/shell";
import { getDb } from "../../../db/client";
import { events, notifications } from "../../../db/schema";
import { getActor } from "../../../modules/identity/access";
import { markRead } from "../../../modules/notifications/actions";

export default async function NotificationsPage() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const rows = await getDb().select({ id: notifications.id, body: notifications.body, readAt: notifications.readAt, visibleAt: notifications.visibleAt, event: events.title })
    .from(notifications).innerJoin(events, eq(events.id, notifications.eventId))
    .where(and(eq(notifications.userId, actor.userId), lte(notifications.visibleAt, new Date()))).orderBy(desc(notifications.visibleAt)).limit(100);
  return <Shell signedIn><h1 className="page-title">Bildirimler</h1>
    {!rows.length ? <p>Henüz bildirimin yok. Duyurular ve hatırlatmalar burada görünür.</p> : <section className="card">
      {rows.some(({ readAt }) => !readAt) && <ActionForm action={markRead} label="Tümünü okundu say"><ScopeFields id="all" /></ActionForm>}
      <ul className="list">{rows.map((row) => {
        const [title, ...body] = row.body.split("\n");
        return <li key={row.id} className="notice" data-unread={!row.readAt}><strong>{title}</strong>{!!body.length && <p>{body.join("\n")}</p>}
          <small>{row.event} · {row.visibleAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium", timeStyle: "short" })}{!row.readAt && " · Okunmadı"}</small>
          {!row.readAt && <ActionForm action={markRead} label="Okundu say"><ScopeFields id={row.id} /></ActionForm>}</li>;
      })}</ul></section>}
  </Shell>;
}
