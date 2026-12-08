import { and, desc, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "../../../../../components/action-form";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { applications, eventCategories, events, invitations, outboxMessages } from "../../../../../db/schema";
import { decide, reviewEvidence } from "../../../../../modules/admissions/actions";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ after?: string }> };
export default async function ApplicationsPage({ params, searchParams }: Props) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();

  const db = getDb();
  const cursor = z.uuid().safeParse((await searchParams).after);
  const [[event], candidates, deliveries] = await Promise.all([
    db.select({ title: events.title }).from(events).where(eq(events.id, id)),
    db.select({
      id: applications.id, name: applications.fullName, email: applications.email, status: applications.status,
      category: eventCategories.label, gpa: applications.gpa, classYear: applications.classYear,
    }).from(applications).innerJoin(eventCategories, eq(eventCategories.id, applications.categoryId))
      .where(and(eq(applications.eventId, id), cursor.success ? gt(applications.id, cursor.data) : undefined))
      .orderBy(applications.id).limit(21),
    db.select({ applicationId: invitations.applicationId, status: outboxMessages.state })
      .from(outboxMessages).innerJoin(invitations, eq(invitations.id, outboxMessages.invitationId))
      .where(eq(outboxMessages.eventId, id)).orderBy(desc(outboxMessages.availableAt)).limit(100),
  ]);
  if (!event) notFound();

  return <Shell signedIn>
    <h1 className="page-title">{event.title} · Başvurular</h1>
    {!candidates.length && <p>Başvuru bulunamadı.</p>}
    <div className="stack">
      {candidates.slice(0, 20).map((candidate) => <article className="card" key={candidate.id}>
        <h2>{candidate.name}</h2>
        <p>{candidate.email} · {candidate.category} · Sınıf {candidate.classYear} · GNO {candidate.gpa}</p>
        <p>Durum · {candidate.status}{deliveries.find(({ applicationId }) => applicationId === candidate.id) &&
          ` · Davet e-postası: ${deliveries.find(({ applicationId }) => applicationId === candidate.id)?.status}`}</p>
        <Link className="underline" href={`/api/transkript/${candidate.id}`}>Transkripti indir</Link>
        {["submitted", "under_review", "waitlisted"].includes(candidate.status) && <div className="grid-cards">
          <ActionForm action={reviewEvidence} label="Öğrencilik incelemesini kaydet">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <label>Belge kararı<select name="decision"><option value="verified">Öğrencilik doğrulandı</option><option value="additional_evidence">Ek belge gerekli</option></select></label>
            <label>Gerekçe<textarea name="reason" minLength={3} maxLength={1500} required /></label>
          </ActionForm>
          <ActionForm action={decide} label="Seçim kararını kaydet" confirm="Başvuru kararı kaydedilsin mi?">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <label>Seçim kararı<select name="decision"><option value="accepted">Asil</option><option value="waitlisted">Yedek</option><option value="rejected">Ret</option></select></label>
            <label>Gerekçe<textarea name="reason" minLength={3} maxLength={1500} required /></label>
          </ActionForm>
        </div>}
      </article>)}
    </div>
    {candidates.length > 20 && <Link className="button" href={`?after=${candidates[19].id}`}>Sonraki sayfa</Link>}
  </Shell>;
}
