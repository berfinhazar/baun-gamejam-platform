import { asc, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "../../../../components/action-form";
import { Shell } from "../../../../components/shell";
import { getDb } from "../../../../db/client";
import { eventCategories, eventPhases, eventRuleVersions, events, formFields, formVersions, storageQuotas, themeVersions } from "../../../../db/schema";
import { persistEvent, publishArchive } from "../../../../modules/events/actions";
import { baseApplicationKeys } from "../../../../modules/events/service";
import { getActor } from "../../../../modules/identity/access";
import { canAccess } from "../../../../modules/identity/policy";

export default async function EventEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const existing = id !== "yeni";
  if (existing ? !z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id }) : !actor.systemAdmin) notFound();

  const db = getDb();
  const [event, phases, categories, theme, form, rules, quota] = existing ? await Promise.all([
    db.select().from(events).where(eq(events.id, id)).then(([row]) => row),
    db.select().from(eventPhases).where(eq(eventPhases.eventId, id)),
    db.select().from(eventCategories).where(eq(eventCategories.eventId, id)),
    db.select().from(themeVersions).where(eq(themeVersions.eventId, id)).orderBy(desc(themeVersions.version)).limit(1).then(([row]) => row),
    db.select().from(formVersions).where(eq(formVersions.eventId, id)).orderBy(desc(formVersions.version)).limit(1).then(([row]) => row),
    db.select().from(eventRuleVersions).where(eq(eventRuleVersions.eventId, id)).orderBy(desc(eventRuleVersions.version)).limit(1).then(([row]) => row),
    db.select().from(storageQuotas).where(eq(storageQuotas.eventId, id)).then(([row]) => row),
  ] as const) : [undefined, [], [], undefined, undefined, undefined, undefined] as const;
  if (existing && !event) notFound();
  const fields = form ? await db.select().from(formFields).where(eq(formFields.formVersionId, form.id)).orderBy(asc(formFields.position)) : [];
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  return <Shell signedIn>
    <h1 className="page-title">{event?.title ?? "Yeni etkinlik"}</h1>
    {event && <nav className="actions" aria-label="Etkinlik yönetimi"><Link className="button button-secondary" href={`/panel/etkinlikler/${id}/operasyon`}>Organizasyon araçları</Link>
      <Link className="button button-secondary" href={`/panel/etkinlikler/${id}/basvurular`}>Başvuruları incele</Link>
      <Link className="button button-secondary" href={`/panel/etkinlikler/${id}/istatistik`}>İstatistikler</Link></nav>}
    {event?.status === "archived" ? <Link href={`/etkinlik/${event.slug}`}>Arşiv sayfasını aç</Link> : <section className="card">
      <ActionForm action={persistEvent} label="Etkinliği kaydet">
        {existing && <input type="hidden" name="id" value={id} />}
        <div className="grid-cards">
          <label>Ad<input name="title" defaultValue={event?.title} required /></label>
          <label>Adres kodu<input name="slug" defaultValue={event?.slug} required /></label>
          <label>Yıl<input name="year" type="number" defaultValue={event?.year} required /></label>
          <label>Konum<input name="location" defaultValue={event?.location} required /></label>
          <label>İletişim e-postası<input name="contactEmail" type="email" defaultValue={event?.contactEmail} required /></label>
          <label>Saat dilimi<input name="timezone" defaultValue={event?.timezone ?? "Europe/Istanbul"} required /></label>
          <label>Davet süresi (saat)<input name="inviteHours" type="number" defaultValue={rules?.inviteHours} required /></label>
          <label>Devam eşiği (%)<input name="attendanceThreshold" type="number" step=".01" defaultValue={rules?.attendanceThreshold ? Number(rules.attendanceThreshold) : undefined} required /></label>
          <label>Depolama kotası (MiB)<input name="quotaMb" type="number" defaultValue={quota ? Number(quota.maxBytes / 1048576n) : undefined} required /></label>
          <label>Yazı tipi<select name="fontKey" defaultValue={theme?.fontKey}><option value="space-grotesk">Space Grotesk</option><option value="inter">Inter</option></select></label>
        </div>
        <label>Açıklama<textarea name="description" required defaultValue={event?.description} /></label>
        <label>Kurallar<textarea name="rules" defaultValue={event?.rules} /></label>
        <label>Aşamalar (ISO tarihli JSON)<textarea name="phases" rows={8} defaultValue={json(phases.map(({ kind, startsAt, endsAt, visible }) => ({ kind, startsAt, endsAt, visible })))} placeholder='[{"kind":"application","startsAt":"2027-01-01T09:00:00+03:00","endsAt":"2027-01-15T18:00:00+03:00","visible":true}]' /></label>
        <label>Kategoriler (JSON)<textarea name="categories" rows={6} defaultValue={json(categories.map(({ code, label, capacity }) => ({ code, label, capacity })))} placeholder='[{"code":"programmer","label":"Programcı","capacity":16}]' /></label>
        <label>Ek form alanları (JSON)<textarea name="customFields" rows={5} defaultValue={json(fields.filter(({ key }) => !baseApplicationKeys.has(key)).map(({ key, label, fieldType, required }) => ({ key, label, fieldType, required })))} /></label>
        <label>Renk paleti (JSON)<textarea name="palette" rows={8} required defaultValue={json(theme?.palette ?? { background: "#0B1020", surface: "#151D32", text: "#F1F5FF", accent: "#65F8BE", lightBackground: "#F4F6FC", lightText: "#172034" })} /></label>
        <label className="check"><input name="publish" type="checkbox" defaultChecked={event?.status === "published"} /> Yayına al</label>
      </ActionForm>
    </section>}
    {event?.status === "published" && <ActionForm action={publishArchive} label="Etkinliği arşivle" confirm="Etkinlik ve mevcut teması kalıcı arşive alınsın mı?">
      <input type="hidden" name="id" value={id} />
    </ActionForm>}
  </Shell>;
}
