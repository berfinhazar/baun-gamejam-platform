import { applicationDeadline, jamTitle } from "../../../../modules/events/editions";
import { ProgramSearch } from "../../../../components/program-search";
import { ApplicationProgress } from "../../../../components/application-progress";
import { ApplicationEmail, EmailInput } from "../../../../components/application-email";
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
  const historical = demo && slug === "demo-basvuru";
  const ready = Boolean(process.env.APP_DATA_KEY && process.env.S3_REGION && process.env.PRIVATE_BUCKET && process.env.CLAMD_HOST);
  const extra = form?.fields.filter(({ key }) => !baseApplicationKeys.has(key)) ?? [];

  return <Shell>
    <div className="apply-layout">
      <header className="apply-heading">
        <Link className="apply-back" href={`/etkinlik/${slug}`}>← Etkinlik bilgileri</Link>
        <p className="apply-event">{historical ? jamTitle : event.title}</p>
        <h1>Game Jam <em>başvurusu</em></h1>
        {historical ? <p>Son başvuru <time dateTime="2026-11-29">{applicationDeadline}</time> · Başvurular kapandı</p> : form && <p>Son başvuru <time dateTime={form.closesAt.toISOString()}>
          {form.closesAt.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "long", timeStyle: "short" })}
        </time></p>}
      </header>

      {!form ? <section className="apply-panel"><h2>Başvuru dönemi kapalı</h2><p>Tarihleri etkinlik sayfasından takip edebilirsin.</p></section>
        : <>
          {demo && <p className="apply-notice">Bu form yalnızca deneme içindir. Teknokent’e başvuru iletmez. Kurgu bilgiler kullan.</p>}
          {!demo && !ready && <p className="apply-notice" role="status">Yerel önizlemede belge gönderimi kapalı. Formu kişisel bilgi girmeden inceleyebilirsin.</p>}
          <ApplicationEmail><div className="apply-columns">
            <aside className="apply-sidebar">
              <section className="apply-panel" aria-labelledby="apply-verification">
                <h2 id="apply-verification"><span aria-hidden="true">01</span>E-posta doğrulaması</h2>
                <p>{demo ? "Tek kullanımlık kod burada görünür. Kodu ikinci adımda gir. Geçerlilik süresi 15 dakika." : "Adresin sana ait olduğunu doğrulamak için e-postana gelen kodu 15 dakika içinde forma gir."}</p>
                <ActionForm action={sendCode} label={demo ? "Doğrulama kodunu göster" : "E-postama kod gönder"} pendingMessage="Tek kullanımlık kodun hazırlanıyor…">
                  <input type="hidden" name="eventId" value={event.id} />
                  <EmailInput demo={demo} />
                </ActionForm>
              </section>
              <details className="apply-panel apply-guide">
                <summary>{demo ? "Deneme başvuruları nasıl değerlendirilir?" : "Başvurular nasıl değerlendirilir?"}</summary>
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
              <ActionForm action={apply} label={demo ? "Deneme başvurusunu kaydet" : "Başvuruyu gönder"} pendingMessage="Son kontrol… Başvurun kaydediliyor.">
                <input type="hidden" name="eventId" value={event.id} />
                <ApplicationProgress />
                <fieldset className="apply-fields">
                  <legend>Kimlik ve iletişim</legend>
                  <label className="apply-full">Ad soyad<input name="fullName" placeholder="Adını ve soyadını gir" autoComplete={demo ? "off" : "name"} required /></label>
                  <EmailInput demo={demo} mirror />
                  <label>E-posta doğrulama kodu<input name="code" autoComplete="one-time-code" pattern="[A-Z0-9]{12}" maxLength={12} placeholder="12 karakterli kodu gir" required /></label>
                  <label>Öğrenci numarası<input name="studentNumber" placeholder="Okul numaranı gir" pattern="[0-9]{4,24}" inputMode="numeric" required /></label>
                  <label>Telefon<input type="tel" name="phone" placeholder="05xx xxx xx xx" autoComplete={demo ? "off" : "tel"} required /></label>
                </fieldset>
                <fieldset className="apply-fields">
                  <legend>Öğrenim bilgileri</legend>
                  <ProgramSearch programs={options.programs} />
                  <label>Sınıf<input type="number" name="classYear" placeholder="Sınıfını gir" min={1} max={20} required /></label>
                  <label className="apply-full">Başvuru kategorisi<select name="categoryId" defaultValue="" required><option value="" disabled>Seçim yap</option>
                    {options.choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select></label>
                  <div className="apply-full apply-file">
                    <label htmlFor="transcript">Transkript · PDF yükle</label>
                    <p id="gpa-help">GANO gönderim sırasında belgeden okunur. Okunamazsa hoca kontrol eder. En fazla 10 MB ve 40 sayfa, şifresiz PDF.</p>
                    {demo && <div className="demo-files">
                      <p>Ortak demoda yalnızca aşağıdaki kurgu belgeler kabul edilir. Birini indirip aşağıdan yükle.</p>
                      <a href="/api/deneme-transkript?belge=a" download>Transkript A ↓</a>
                      <a href="/api/deneme-transkript?belge=b" download>Transkript B ↓</a>
                      <a href="/api/deneme-transkript?belge=c" download>İnceleme örneği ↓</a>
                    </div>}
                    <input id="transcript" name="transcript" type="file" accept="application/pdf,.pdf" aria-describedby="gpa-help" required />
                  </div>
                </fieldset>
                {!!extra.length && <fieldset className="apply-fields">
                  <legend>Ek bilgiler</legend>
                  <small className="apply-full">Yerel yapay zekâ, motivasyon, deneyim ve araç yanıtlarından değerlendiren ekibe alıntılar gösterir. Kararı ekip verir. Bu alanlara kişisel bilgi yazma.</small>
                  {extra.map(({ key, label, fieldType, required }) => (
                    <label className={fieldType === "long_text" ? "apply-full" : undefined} key={key}>
                      {label}{!required && <small>İsteğe bağlı</small>}
                      {fieldType === "long_text" ? <textarea name={`custom.${key}`} placeholder={label + " gir"} required={required} maxLength={6000} rows={4} />
                        : <input name={`custom.${key}`} placeholder={label + " gir"} required={required} type={fieldType === "url" || fieldType === "email" ? fieldType
                          : fieldType === "phone" ? "tel" : fieldType === "integer" || fieldType === "decimal" ? "number" : "text"}
                          step={fieldType === "decimal" ? "any" : undefined} />}
                    </label>
                  ))}
                </fieldset>}
              </ActionForm>
            </section>
          </div></ApplicationEmail>
        </>}
    </div>
  </Shell>;
}
