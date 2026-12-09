import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "../../../../components/shell";
import { ActionForm } from "../../../../components/action-form";
import { getDb } from "../../../../db/client";
import { events } from "../../../../db/schema";
import { currentSelection } from "../../../../modules/admissions/ranking";
import { formOptions, openForm } from "../../../../modules/admissions/form";
import { apply, sendCode } from "../../../../modules/admissions/actions";
import { baseApplicationKeys } from "../../../../modules/events/service";
import "../../../world.css";

export const dynamic = "force-dynamic";

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const db = getDb();
  const [event] = await db.select({ id: events.id, title: events.title }).from(events)
    .where(and(eq(events.slug, (await params).slug), eq(events.status, "published")));
  if (!event) notFound();
  const [form, options, selection] = await Promise.all([openForm(db, event.id), formOptions(db, event.id), currentSelection(event.id)]);
  const ready = Boolean(process.env.APP_DATA_KEY && process.env.S3_REGION && process.env.PRIVATE_BUCKET && process.env.CLAMD_HOST);
  return <Shell>
    <section className="event-mast application-mast">
      <Link className="world-text-link" href={`/etkinlik/${(await params).slug}`}>← Etkinliğe dön</Link>
      <p className="event-mast-label">{event.title}</p>
      <h1>Game Jam’e başvur.</h1>
      <p>Üniversite e-postanı doğrula, bilgilerini tamamla ve PDF transkriptini gönder.</p>
    </section>
    {!form ? <section className="card"><h2>Başvuru dönemi açık değil</h2><p>Tarihleri etkinlik sayfasından takip edebilirsin.</p></section>
      : <>{!ready && <p className="application-notice" role="status">Bu önizlemede formu inceleyebilirsin. Gerçek başvuru göndermek için dosya depolama ve tarama servislerinin yapılandırılması gerekiyor.</p>}
      <div className="application-grid">
      <section className="card">
        <p className="application-step">01 / DOĞRULAMA</p><h2>Üniversite e-postanı doğrula</h2><p>Gelen kodu ikinci bölümdeki doğrulama alanına yaz.</p>
        <ActionForm action={sendCode} label="Doğrulama kodu iste" pendingMessage="Kod isteği işleniyor…">
          <input type="hidden" name="eventId" value={event.id} />
          <label>Üniversite e-postası<input type="email" name="email" required maxLength={254} /></label>
        </ActionForm>
        <details className="application-review-guide">
          <summary>Adaylar nasıl değerlendirilir?</summary>
          <p>Organizatör önce öğrencilik durumunu inceleyip adayları yayımlanan ölçütlere göre değerlendirir. Asil ve yedek kararları kategori kontenjanı içinde gerekçelendirilir.</p>
          {!!selection?.criteria.length && <ul className="list">{selection.criteria.map((item) =>
            <li key={item.id}>{item.label} <small>Ağırlık %{Number(item.weight)}</small></li>)}</ul>}
          {Array.isArray(selection?.rule.classPriorityYears) && selection.rule.classPriorityYears.length > 0 &&
            <p>Öncelikli sınıflar · {selection.rule.classPriorityYears.join(", ")}</p>}
          {selection?.rule.previousRejectionPriority && <p>Önceki yıllarda ret alan adaylar önceliğe sahiptir.</p>}
        </details>
      </section>
      <section className="card">
        <p className="application-step">02 / BAŞVURU</p><h2>Başvuru bilgileri</h2>
        <ActionForm action={apply} label="Başvuruyu gönder" pendingMessage="Başvuru bilgileri kontrol ediliyor…">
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
    </div></>}
  </Shell>;
}
