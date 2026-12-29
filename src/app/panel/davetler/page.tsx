import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "../../../components/shell";
import { ActionForm } from "../../../components/action-form";
import { getDb } from "../../../db/client";
import { applications, events, invitations } from "../../../db/schema";
import { respond } from "../../../modules/admissions/actions";
import { getActor } from "../../../modules/identity/access";

const statusLabels: Record<string, string> = { pending: "Yanıtın bekleniyor", confirmed: "Katılımın onaylandı", declined: "Katılmayacağını bildirdin", expired: "Süresi doldu" };

export default async function InvitationsPage() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris?devam=davetler");
  const entries = await getDb().select({ id: invitations.id, status: invitations.status, expiresAt: invitations.expiresAt, title: events.title })
    .from(invitations).innerJoin(applications, eq(applications.id, invitations.applicationId))
    .innerJoin(events, eq(events.id, invitations.eventId)).where(eq(applications.userId, actor.userId))
    .orderBy(desc(invitations.issuedAt)).limit(40);
  return <Shell signedIn>
    <h1 className="page-title">Katılım davetleri</h1>
    {!entries.length && <p>Davet bulunamadı.</p>}
    <div className="stack">{entries.map(({ id, title, status, expiresAt }) => <section key={id} className="card">
      <h2>{title}</h2>
      <p>Durum · {status === "pending" && expiresAt <= new Date() ? statusLabels.expired : statusLabels[status] ?? status}</p>
      {status === "pending" && expiresAt > new Date() && <ActionForm action={respond} label="Katılım yanıtını gönder" confirm="Katılım yanıtın kaydedilsin mi?">
        <input type="hidden" name="invitationId" value={id} />
        <label>Katılım yanıtı<select name="response"><option value="yes">Katılacağım</option><option value="no">Katılamayacağım</option></select></label>
      </ActionForm>}
    </section>)}</div>
  </Shell>;
}
