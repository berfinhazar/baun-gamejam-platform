import { ApplicationProgress } from "../../../../components/application-progress";
import { randomInt } from "node:crypto";
import { demoEnabled } from "../../../../modules/identity/demo";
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
import "./application.css";

export const dynamic = "force-dynamic";

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!process.env.DATABASE_URL) notFound();
  const db = getDb();
  const [event] = await db.select({ id: events.id, title: events.title, timezone: events.timezone }).from(events)
    .where(and(eq(events.slug, slug), eq(events.status, "published")));
  if (!event) notFound();
  const [form, options, selection] = await Promise.all([openForm(db, event.id), formOptions(db, event.id), currentSelection(event.id)]);
  const demo = demoEnabled();
  const serial = demo ? String(randomInt(10000000, 99999999)) : undefined;
  const address = demo ? `oyuncu${serial}@students.gamejam.example.test` : undefined;
  const ready = Boolean(process.env.APP_DATA_KEY && process.env.S3_REGION && process.env.PRIVATE_BUCKET && process.env.CLAMD_HOST);
  const extra = form?.fields.filter(({ key }) => !baseApplicationKeys.has(key)) ?? [];

  return <Shell>
    <div className="apply-layout">
      <header className="apply-heading">
        <Link className="apply-back" href={`/etkinlik/${slug}`}>← Etkinlik bilgileri</Link>
        <p className="apply-event">{event.title}</p>
        <h1>Game Jam <em>başvurusu</em></h1>
        {form && <p>Son başvuru <time dateTime={form.closesAt.toISOString()}>
          {form.closesAt.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "long", timeStyle: "short" })}
        </time></p>}
      </header>

      {!form ? <section className="apply-panel"><h2>Başvuru dönemi kapalı</h2><p>Tarihleri etkinlik sayfasından takip edebilirsin.</p></section>
        : <>
          {demo && <p className="apply-notice">Demo başvurusu için örnek bilgiler hazır. Kod isteğinde bulunup ekranda görünen kodu forma yaz. Kişisel bilgi girme.</p>}
          {!demo && !ready && <p className="apply-notice" role="status">Yerel önizlemede belge gönderimi kapalı. Formu kişisel bilgi girmeden inceleyebilirsin.</p>}
          <div className="apply-columns">
            <aside className="apply-sidebar">
              <section className="apply-panel" aria-labelledby="apply-verification">
                <h2 id="apply-verification"><span aria-hidden="true">01</span>Kodunu al</h2>
                <p>{demo ? "Kod bu ekranda gösterilir." : "Üniversite adresine gelen kodu başvuru formuna yaz."}</p>
                <ActionForm action={sendCode} label="Kod iste" pendingMessage="Tek kullanımlık kodun hazırlanıyor…">
                  <input type="hidden" name="eventId" value={event.id} />
                  <label>Üniversite e-postası<input type="email" name="email" defaultValue={address} readOnly={demo} autoComplete="email" required maxLength={254} /></label>
                </ActionForm>
              </section>
              <details className="apply-panel apply-guide">
                <summary>Başvurular nasıl değerlendirilir?</summary>
                <p>Organizatör önce öğrencilik durumunu doğrular. Asil ve yedek kararları, yayımlanan ölçütler ve kategori kontenjanı üzerinden gerekçelendirilir.</p>
                {!!selection?.criteria.length && <ul className="list">{selection.criteria.map((item) =>
                  <li key={item.id}>{item.label} <small>Ağırlık %{Number(item.weight)}</small></li>)}</ul>}
                {Array.isArray(selection?.rule.classPriorityYears) && selection.rule.classPriorityYears.length > 0 &&
                  <p>Sınıf bonusu · {selection.rule.classPriorityYears.join(", ")}. sınıflara +{selection.rule.classBonus} puan</p>}
                {selection?.rule.previousRejectionPriority && <p>Önceki yıllarda ret alan adaylara +{selection.rule.rejectionBonus} puan eklenir.</p>}
              </details>
            </aside>

            <section className="apply-panel apply-main" aria-labelledby="apply-details">
              <h2 id="apply-details"><span aria-hidden="true">02</span>Başvuru formu</h2>
              <ActionForm action={apply} label="Başvuruyu gönder" pendingMessage="Son kontrol… Başvurun kaydediliyor.">
                <input type="hidden" name="eventId" value={event.id} />
                <ApplicationProgress />
                <fieldset className="apply-fields">
                  <legend>Kimlik ve iletişim</legend>
                  <label className="apply-full">Ad soyad<input name="fullName" defaultValue={demo ? "Demo Oyuncu" : undefined} autoComplete="name" required /></label>
                  <label>Üniversite e-postası<input type="email" name="email" defaultValue={address} readOnly={demo} autoComplete="email" required /></label>
                  <label>E-posta doğrulama kodu<input name="code" autoComplete="one-time-code" pattern="[A-Z0-9]{12}" maxLength={12} placeholder="12 karakter" required /></label>
                  <label>Öğrenci numarası<input name="studentNumber" defaultValue={serial} inputMode="numeric" required /></label>
                  <label>Telefon<input type="tel" name="phone" defaultValue={demo ? "0000000000" : undefined} autoComplete="tel" required /></label>
                </fieldset>
                <fieldset className="apply-fields">
                  <legend>Öğrenim bilgileri</legend>
                  <label className="apply-full">Fakülte ve bölüm<select name="departmentId" defaultValue={demo ? options.programs[0]?.id : ""} required><option value="" disabled>Seçim yap</option>
                    {options.programs.map(({ id, faculty, program }) => <option key={id} value={id}>{faculty} / {program}</option>)}
                  </select></label>
                  <label>Sınıf<input type="number" name="classYear" defaultValue={demo ? 2 : undefined} min={1} max={20} required /></label>
                  <label>Genel not ortalaması<input type="number" name="gpa" defaultValue={demo ? "3.25" : undefined} min={0} max={4} step=".01" required /></label>
                  <label className="apply-full">Başvuru kategorisi<select name="categoryId" defaultValue={demo ? options.choices[0]?.id : ""} required><option value="" disabled>Seçim yap</option>
                    {options.choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select></label>
                  {demo ? <p className="apply-full">Örnek PDF transkript otomatik eklenir.</p> : <label className="apply-full apply-file">Transkript <small>PDF · En fazla 10 MB</small>
                    <input type="file" name="transcript" accept="application/pdf" required />
                  </label>}
                </fieldset>
                {!!extra.length && <fieldset className="apply-fields">
                  <legend>Ek bilgiler</legend>
                  {extra.map(({ key, label, fieldType, required }) => (
                    <label className={fieldType === "long_text" ? "apply-full" : undefined} key={key}>
                      {label}{!required && <small>İsteğe bağlı</small>}
                      {fieldType === "long_text" ? <textarea name={`custom.${key}`} required={required} maxLength={6000} rows={4} />
                        : <input name={`custom.${key}`} required={required} type={fieldType === "url" || fieldType === "email" ? fieldType
                          : fieldType === "phone" ? "tel" : fieldType === "integer" || fieldType === "decimal" ? "number" : "text"}
                          step={fieldType === "decimal" ? "any" : undefined} />}
                    </label>
                  ))}
                </fieldset>}
              </ActionForm>
            </section>
          </div>
        </>}
    </div>
  </Shell>;
}
