import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "../../../components/shell";
import { DateField } from "../../../components/date-field";
import { ActionForm } from "../../../components/action-form";
import { getDb } from "../../../db/client";
import { creativeFields, creativeInputs, eventRoles, events, teamGenerations, teamMembers, teams, users } from "../../../db/schema";
import { getActor } from "../../../modules/identity/access";
import { creativeAction } from "../../../modules/community/creative";
import { labels, privileges } from "../../../modules/community/rules";

export default async function CreativePage() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const ids = actor.roles.filter(r => privileges(actor, r.eventId).contribute).map(r => r.eventId);
  const entries = await getDb().select({ id: events.id, title: events.title }).from(events)
    .where(and(inArray(events.id, ids), eq(events.status, "published")));
  return <Shell signedIn>
    <h1 className="page-title">Yaratıcı girdiler</h1>
    <p>Fikirlerin takımın açıklanana kadar sana özel. Sonrasında yalnızca takım arkadaşların görebilir.</p>
    {!entries.length && <p>Katıldığın açık bir etkinlik yok.</p>}
    <div className="stack">{entries.map(event => <section className="card" key={event.id}>
      <h2>{event.title}</h2>
      <Ideas eventId={event.id} userId={actor.userId} {...privileges(actor, event.id)} />
    </section>)}</div>
  </Shell>;
}

async function Ideas({ eventId, userId, participant, moderator }: {
  eventId: string; userId: string; participant: boolean; moderator: boolean;
}) {
  const db = getDb();
  const fields = await db.select().from(creativeFields).where(eq(creativeFields.eventId, eventId)).orderBy(creativeFields.position);
  const scope = <input name="eventId" type="hidden" value={eventId} />;
  const setup = <ActionForm action={creativeAction} label={fields.length ? "Alanları güncelle" : "Alanları aç"} confirm="Yanıt geldikten sonra alan sayıları değişmez, yalnızca süre uzatılabilir. Onaylıyor musun?">
    {scope}<input name="mode" type="hidden" value="configure" />
    {Object.entries(labels).map(([key, label]) => <label key={key}>{label} sayısı
      <input type="number" name={key} min={0} max={8} required defaultValue={fields.length ? fields.filter(({ kind }) => kind === key).length : key === "sentence" ? 1 : 2} />
    </label>)}
    <DateField name="deadline" label="Son tarih" value={fields[0]?.deadline} />
  </ActionForm>;
  if (!fields.length) return moderator ? setup : <p>Organizatör henüz alanları açmadı.</p>;

  const roster = db.select({ id: users.id, name: users.name }).from(users)
    .innerJoin(eventRoles, eq(users.id, eventRoles.userId)).where(and(eq(eventRoles.eventId, eventId),
      eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt), eq(users.active, true)));
  const people = moderator ? await roster : [];
  const progress = moderator ? await db.select({ field: creativeInputs.fieldId, user: creativeInputs.userId })
    .from(creativeInputs).where(eq(creativeInputs.eventId, eventId)) : [];
  const active = and(eq(teamMembers.eventId, eventId), isNull(teamMembers.leftAt), isNotNull(teamMembers.joinedAt));
  const mine = db.select({ id: teamMembers.teamId }).from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId)).innerJoin(teamGenerations, eq(teamGenerations.id, teams.generationId))
    .where(and(active, eq(teamMembers.userId, userId), eq(teamGenerations.state, "published")));
  const teammates = participant ? await db.select({ id: users.id, name: users.name }).from(teamMembers)
    .innerJoin(users, eq(users.id, teamMembers.userId)).innerJoin(eventRoles, eq(users.id, eventRoles.userId))
    .where(and(active, inArray(teamMembers.teamId, mine), eq(users.active, true), eq(eventRoles.eventId, eventId),
      eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt))) : [];
  const answers = participant ? await db.select().from(creativeInputs).where(and(eq(creativeInputs.eventId, eventId),
    inArray(creativeInputs.userId, [userId, ...teammates.map(t => t.id)]))) : [];
  const now = new Date();
  const editable = fields.some(f => f.deadline > now);
  const controls = fields.map(f => {
    const value = answers.find(a => a.userId === userId && a.fieldId === f.id)?.value;
    return <label key={f.id}>{f.label} · {value ? "Kaydedildi" : f.required ? "Eksik" : "İsteğe bağlı"}
      <input name={f.id} type={f.kind === "color" ? "color" : "text"} maxLength={f.kind === "concept" ? 80 : 500}
        defaultValue={value ?? (f.kind === "color" ? (f.position % 2 ? "#ff8765" : "#35617f") : "")}
        disabled={f.deadline <= now} />
      <small>Son tarih · {f.deadline.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}</small>
    </label>;
  });
  return <>
    {moderator && <details><summary>Alanları ve süreyi düzenle</summary>{setup}</details>}
    {moderator && <details><summary>Eksik alan takibi · {people.length} katılımcı</summary>
      {people.map(p => {
        const missing = fields.filter(f => f.required && !progress.some(a => a.user === p.id && a.field === f.id));
        return <p key={p.id}>{p.name} · {missing.map(f => f.label).join(", ") || "Tamamlandı"}</p>;
      })}
    </details>}
    {participant && (editable ? <ActionForm action={creativeAction} label="Fikirlerimi kaydet">
      {scope}{controls}<small>Boş bırakılan alanlarda önceki değer korunur.</small>
    </ActionForm> : <div className="form"><p>Düzenleme sona erdi.</p>{controls}</div>)}
    {teammates.filter(t => t.id !== userId).map(t => <details key={t.id}><summary>{t.name} · Takım arkadaşın</summary>
      {fields.map(f => <p key={f.id}>{f.label} · {answers.find(a => a.userId === t.id && a.fieldId === f.id)?.value ?? "—"}</p>)}
    </details>)}
  </>;
}
