import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "../../../../components/action-form";
import { EventNav } from "../../../../components/event-nav";
import { RowsEditor } from "../../../../components/rows-editor";
import { ScopeFields } from "../../../../components/scope-fields";
import { Shell } from "../../../../components/shell";
import { ThemeFields } from "../../../../components/theme-fields";
import { getDb } from "../../../../db/client";
import { eventCategories, eventFaqs, eventPeople, eventPhases, eventRoles, eventRuleVersions, events, formFields, formVersions, storageQuotas, themeVersions, users } from "../../../../db/schema";
import { duplicateEvent, persistContent, persistEvent, publishArchive } from "../../../../modules/events/actions";
import { pageSections, sectionOrder } from "../../../../modules/events/sections";
import { baseApplicationKeys } from "../../../../modules/events/service";
import { toLocal } from "../../../../modules/events/time";
import { getActor } from "../../../../modules/identity/access";
import { canAccess } from "../../../../modules/identity/policy";
import { parsePalette } from "../../../../theme/tokens";

const phaseNames = { application: "Başvuru", training: "Eğitim", jam: "Yarışma", results: "Sonuç" };
const fieldTypes = { text: "Kısa metin", long_text: "Uzun metin", email: "E-posta", phone: "Telefon", integer: "Tam sayı", decimal: "Ondalık sayı", url: "Bağlantı" };
const options = (names: Record<string, string>) => Object.entries(names).map(([value, label]) => ({ value, label }));
const defaultPalette = { background: "#0B0912", surface: "#15101F", text: "#FAF7FF", accent: "#FFD191", lightBackground: "#F6F2EA", lightText: "#241A33" };
const images = { logoKey: "Logo", coverKey: "Kapak görseli", backgroundKey: "Arka plan görseli" } as const;

export default async function EventEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const existing = id !== "yeni";
  if (existing ? !z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id }) : !actor.systemAdmin) notFound();

  const db = getDb();
  const [event, phases, categories, theme, form, rules, quota, faqs, people, staff] = existing ? await Promise.all([
    db.select().from(events).where(eq(events.id, id)).then(([row]) => row),
    db.select().from(eventPhases).where(eq(eventPhases.eventId, id)).orderBy(asc(eventPhases.startsAt)),
    db.select().from(eventCategories).where(eq(eventCategories.eventId, id)),
    db.select().from(themeVersions).where(eq(themeVersions.eventId, id)).orderBy(desc(themeVersions.version)).limit(1).then(([row]) => row),
    db.select().from(formVersions).where(eq(formVersions.eventId, id)).orderBy(desc(formVersions.version)).limit(1).then(([row]) => row),
    db.select().from(eventRuleVersions).where(eq(eventRuleVersions.eventId, id)).orderBy(desc(eventRuleVersions.version)).limit(1).then(([row]) => row),
    db.select().from(storageQuotas).where(eq(storageQuotas.eventId, id)).then(([row]) => row),
    db.select().from(eventFaqs).where(eq(eventFaqs.eventId, id)).orderBy(asc(eventFaqs.position)),
    db.select().from(eventPeople).where(eq(eventPeople.eventId, id)).orderBy(asc(eventPeople.position)),
    db.selectDistinct({ id: users.id, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, id), isNull(eventRoles.revokedAt), eq(users.active, true))).orderBy(asc(users.name)).limit(300),
  ] as const) : [undefined, [], [], undefined, undefined, undefined, undefined, [], [], []] as const;
  if (existing && !event) notFound();
  const fields = form ? await db.select().from(formFields).where(eq(formFields.formVersionId, form.id)).orderBy(asc(formFields.position)) : [];
  const timezone = event?.timezone ?? "Europe/Istanbul";

  return <Shell signedIn>
    <h1 className="page-title">{event?.title ?? "Yeni etkinlik"}</h1>
    {event && <EventNav id={id} current="" />}
    {event && <p><Link className="underline" href={`/etkinlik/${event.slug}${event.status === "draft" ? "?onizleme=1" : ""}`}>
      {event.status === "draft" ? "Taslağı önizle" : event.status === "archived" ? "Arşiv sayfasını aç" : "Yayındaki sayfayı aç"} ↗</Link></p>}
    {event?.status !== "archived" && <section className="card"><h2>Etkinlik ayarları</h2>
      <ActionForm action={persistEvent} label="Etkinliği kaydet">
        {existing && <ScopeFields id={id} />}
        <div className="grid-cards">
          <label>Ad<input name="title" defaultValue={event?.title} required maxLength={160} /></label>
          <label>Adres kodu<input name="slug" defaultValue={event?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Küçük harf, rakam ve tire" /></label>
          <label>Yıl<input name="year" type="number" min={2000} defaultValue={event?.year} required /></label>
          <label>Konum<input name="location" defaultValue={event?.location} required /></label>
          <label>İletişim e-postası<input name="contactEmail" type="email" defaultValue={event?.contactEmail} required /></label>
          <label>Saat dilimi<input name="timezone" defaultValue={timezone} required /></label>
          <label>Davet süresi (saat)<input name="inviteHours" type="number" min={1} defaultValue={rules?.inviteHours} required /></label>
          <label>Devam eşiği (%)<input name="attendanceThreshold" type="number" min={0} max={100} step=".01" defaultValue={rules?.attendanceThreshold ? Number(rules.attendanceThreshold) : undefined} required /></label>
          <label>Depolama kotası (MB)<input name="quotaMb" type="number" min={1} defaultValue={quota ? Number(quota.maxBytes / 1048576n) : undefined} required /></label>
        </div>
        <label>Açıklama<textarea name="description" required defaultValue={event?.description} /></label>
        <label>Kurallar<textarea name="rules" defaultValue={event?.rules} /></label>
        <RowsEditor name="phases" legend="Takvim" addLabel="Aşama ekle" columns={[
          { key: "kind", label: "Aşama", type: "select", options: options(phaseNames) }, { key: "startsAt", label: "Başlangıç", type: "datetime-local" },
          { key: "endsAt", label: "Bitiş", type: "datetime-local" }, { key: "visible", label: "Sitede göster", type: "checkbox" }]}
          blank={{ kind: "application", startsAt: "", endsAt: "", visible: true }}
          initial={phases.map(({ kind, startsAt, endsAt, visible }) => ({ kind, visible, startsAt: toLocal(startsAt, timezone) ?? "", endsAt: toLocal(endsAt, timezone) ?? "" }))} />
        <RowsEditor name="categories" legend="Kategoriler ve kontenjan" addLabel="Kategori ekle" minimum={1} columns={[
          { key: "code", label: "Kod", pattern: "[a-z][a-z0-9_\\-]*", title: "Küçük harfle başlar" }, { key: "label", label: "Ad" }, { key: "capacity", label: "Kontenjan", type: "number", min: 0 }]}
          blank={{ code: "", label: "", capacity: 1 }} initial={existing ? categories.map(({ code, label, capacity }) => ({ code, label, capacity })) : [{ code: "programmer", label: "Programcı", capacity: 16 }]} />
        <RowsEditor name="customFields" legend="Ek başvuru soruları" addLabel="Soru ekle" columns={[
          { key: "key", label: "Kod", pattern: "[a-z][a-z0-9_]*", title: "Küçük harf, rakam ve alt çizgi" }, { key: "label", label: "Soru" },
          { key: "fieldType", label: "Tür", type: "select", options: options(fieldTypes) }, { key: "required", label: "Zorunlu", type: "checkbox" }]}
          blank={{ key: "", label: "", fieldType: "text", required: false }}
          initial={fields.filter(({ key }) => !baseApplicationKeys.has(key)).map(({ key, label, fieldType, required }) => ({ key, label, fieldType, required }))} />
        <RowsEditor name="layout" legend="Sayfa bölümleri ve sırası" addLabel="Bölüm ekle" columns={[{ key: "section", label: "Bölüm", type: "select", options: options(pageSections) }]}
          blank={{ section: "notices" }} initial={sectionOrder(theme?.homepageLayout).map((section) => ({ section }))} />
        <ThemeFields initial={parsePalette(theme?.palette) ?? defaultPalette} />
        <label>Yazı tipi<select name="fontKey" defaultValue={theme?.fontKey}><option value="space-grotesk">Space Grotesk</option><option value="inter">Inter</option></select></label>
        {existing ? <div className="grid-cards">{Object.entries(images).map(([key, label]) => <label key={key}>{label} (JPEG, PNG, WebP){theme?.[key as keyof typeof images] && " · yüklü"}
          <input type="file" name={key} accept="image/jpeg,image/png,image/webp" /></label>)}</div> : <p className="muted">Görselleri etkinliği kaydettikten sonra yükleyebilirsin.</p>}
        <label className="check"><input name="publish" type="checkbox" defaultChecked={event?.status === "published"} /> Yayına al</label>
      </ActionForm>
    </section>}
    {event && event.status !== "archived" && <section className="card"><h2>Sorular ve kişiler</h2>
      <ActionForm action={persistContent} label="Sayfa içeriğini kaydet"><ScopeFields id={id} />
        <RowsEditor name="faqs" legend="Sık sorulan sorular" addLabel="Soru ekle" columns={[{ key: "question", label: "Soru" }, { key: "answer", label: "Yanıt", type: "textarea" }]}
          blank={{ question: "", answer: "" }} initial={faqs.map(({ question, answer }) => ({ question, answer }))} />
        <RowsEditor name="people" legend="Sayfada görünen eğitmen ve jüri" addLabel="Kişi ekle" columns={[
          { key: "userId", label: "Hesap", type: "select", options: staff.map(({ id: value, name }) => ({ value, label: name })) }, { key: "publicName", label: "Görünen ad" },
          { key: "roleLabel", label: "Görev" }, { key: "bio", label: "Kısa tanıtım", type: "textarea", required: false }]}
          blank={{ userId: staff[0]?.id ?? "", publicName: "", roleLabel: "Eğitmen", bio: "" }}
          initial={people.map(({ userId, publicName, roleLabel, bio }) => ({ userId, publicName, roleLabel, bio: bio ?? "" }))} />
      </ActionForm></section>}
    {event && <div className="grid-cards">
      {actor.systemAdmin && <section className="card"><h2>Yeni yıla kopyala</h2><p>Ayarlar, sorular ve renkler taslak olarak taşınır. Başvurular ve katılımcılar kopyalanmaz.</p>
        <ActionForm action={duplicateEvent} label="Taslak oluştur"><ScopeFields id={id} />
          <label>Yeni adres kodu<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label>
          <label>Yıl<input name="year" type="number" min={2000} defaultValue={event.year + 1} required /></label>
        </ActionForm></section>}
      {event.status === "published" && <section className="card"><h2>Arşive al</h2><p>Etkinlik ve teması bugünkü haliyle saklanır. Sonraki yılların teması arşivi değiştirmez.</p>
        <ActionForm action={publishArchive} label="Etkinliği arşivle" confirm="Etkinlik ve mevcut teması kalıcı arşive alınsın mı?"><ScopeFields id={id} /></ActionForm></section>}
    </div>}
  </Shell>;
}
