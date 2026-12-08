import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Shell } from "../../../../components/shell";
import { ActionForm } from "../../../../components/action-form";
import { getDb } from "../../../../db/client";
import { events } from "../../../../db/schema";
import { formOptions, openForm } from "../../../../modules/admissions/form";
import { apply, sendCode } from "../../../../modules/admissions/actions";
import { baseApplicationKeys } from "../../../../modules/events/service";

export const dynamic = "force-dynamic";

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const db = getDb();
  const [event] = await db.select({ id: events.id, title: events.title }).from(events)
    .where(and(eq(events.slug, (await params).slug), eq(events.status, "published")));
  if (!event) notFound();
  const [form, options] = await Promise.all([openForm(db, event.id), formOptions(db, event.id)]);
  return <Shell>
    <h1 className="page-title">{event.title} · Başvuru</h1>
    {!form ? <p>Başvuru dönemi açık değil.</p> : <div className="grid-cards">
      <section className="card">
        <h2>Üniversite e-postanı doğrula</h2>
        <ActionForm action={sendCode} label="Doğrulama kodu iste">
          <input type="hidden" name="eventId" value={event.id} />
          <label>Üniversite e-postası<input type="email" name="email" required maxLength={254} /></label>
        </ActionForm>
      </section>
      <section className="card">
        <h2>Başvuru bilgileri</h2>
        <ActionForm action={apply} label="Başvuruyu gönder">
          <input type="hidden" name="eventId" value={event.id} />
          <label>Üniversite e-postası<input type="email" name="email" required /></label>
          <label>E-postadaki kod<input name="code" autoComplete="one-time-code" pattern="[A-Z0-9]{12}" required /></label>
          <label>Ad soyad<input name="fullName" autoComplete="name" required /></label>
          <label>Öğrenci numarası<input name="studentNumber" inputMode="numeric" required /></label>
          <label>Telefon<input type="tel" name="phone" autoComplete="tel" required /></label>
          <label>Fakülte ve bölüm<select name="departmentId" defaultValue="" required><option value="" disabled>Seç</option>
            {options.programs.map(({ id, faculty, program }) => <option key={id} value={id}>{faculty} / {program}</option>)}
          </select></label>
          <label>Sınıf<input type="number" name="classYear" min={1} max={20} required /></label>
          <label>GNO<input type="number" name="gpa" min={0} max={4} step=".01" required /></label>
          <label>Kategori<select name="categoryId" defaultValue="" required><option value="" disabled>Seç</option>
            {options.choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label>Transkript (PDF, en fazla 10 MiB)<input type="file" name="transcript" accept="application/pdf" required /></label>
          {form.fields.filter(({ key }) => !baseApplicationKeys.has(key)).map(({ key, label, fieldType, required }) => (
            <label key={key}>{label}{fieldType === "long_text"
              ? <textarea name={`custom.${key}`} required={required} maxLength={6000} />
              : <input name={`custom.${key}`} required={required} type={fieldType === "url" || fieldType === "email" ? fieldType
                : fieldType === "phone" ? "tel" : fieldType === "integer" || fieldType === "decimal" ? "number" : "text"}
                step={fieldType === "decimal" ? "any" : undefined} />}</label>
          ))}
        </ActionForm>
      </section>
    </div>}
  </Shell>;
}
