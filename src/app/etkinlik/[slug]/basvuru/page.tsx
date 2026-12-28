import { TranscriptInput } from "../../../../components/transcript-input";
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
import { Fragment } from "react";

export const dynamic = "force-dynamic";

/** `embedded` → ana sayfadaki başvuru bölümü: aynı form, site kabuğu ve sayfa başlığı olmadan. */
export default async function ApplyPage({ params, embedded = false }: { params: Promise<{ slug: string }>; embedded?: boolean }) {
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

  const Frame = embedded ? Fragment : Shell;
  return <Frame>
    <div className="apply-layout">
      {embedded ? !historical && form && <p className="apply-deadline">Son başvuru <time dateTime={form.closesAt.toISOString()}>
        {form.closesAt.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "long", timeStyle: "short" })}
      </time></p> : <header className="apply-heading">
        <Link className="apply-back" href={historical ? "/arsiv/2026" : `/etkinlik/${slug}`}>← Etkinlik bilgileri</Link>
        <p className="apply-event">{historical ? "Balıkesir Üniversitesi · Oyun Geliştirme Kampı" : event.title}</p>
        <h1>Game Jam <em>başvurusu</em></h1>
        {!historical && form && <p>Son başvuru <time dateTime={form.closesAt.toISOString()}>
          {form.closesAt.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "long", timeStyle: "short" })}
        </time></p>}
      </header>}

      {!form ? <section className="apply-panel"><h2>Başvuru dönemi kapalı</h2><p>Tarihleri etkinlik sayfasından takip edebilirsin.</p></section>
        : <>
          <p className="apply-intro"><strong>Hesap açman gerekmez.</strong> Sonuç e-postana gelir. Kabul edilirsen hesabını o e-postadaki bağlantıyla açarsın.</p>
          {!demo && !ready && <p className="apply-notice" role="status">Yerel önizlemede belge gönderimi kapalı. Formu kişisel bilgi girmeden inceleyebilirsin.</p>}
          <ApplicationEmail>
            <section className="apply-panel apply-verify" aria-labelledby="apply-verification">
              <h2 id="apply-verification"><span aria-hidden="true">1</span>E-postanı doğrula</h2>
              <ActionForm action={sendCode} label="Kod gönder" pendingMessage="Kodun gönderiliyor…">
                <input type="hidden" name="eventId" value={event.id} />
                <EmailInput demo={demo} />
              </ActionForm>
              <div className="form"><label>E-postana gelen kod
                <input form="basvuru-formu" name="code" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
                  pattern="[A-Z0-9]{12}" maxLength={12} placeholder="12 karakter" title="E-postandaki 12 karakterli kod" required />
                <small>Kod 15 dakika geçerlidir.</small>
              </label></div>
            </section>

            <section className="apply-panel apply-main" aria-labelledby="apply-details">
              <h2 id="apply-details"><span aria-hidden="true">2</span>Formu doldur</h2>
              {demo && <p className="apply-notice">Bu bir ders projesidir, başvurun Teknokent’e iletilmez. Paneli örnek hesapla herkes açabilir, bu yüzden forma gerçek kişisel bilgilerini yazma. E-postan şifrelenerek saklanır ve panelde görünmez.</p>}
              <ActionForm id="basvuru-formu" action={apply} label={demo ? "Başvuruyu kaydet" : "Başvuruyu gönder"} pendingMessage="Son kontrol… Başvurun kaydediliyor.">
                <input type="hidden" name="eventId" value={event.id} />
                <fieldset className="apply-fields">
                  <legend>Sen</legend>
                  <label className="apply-full">Ad soyad<input name="fullName" placeholder="Adını ve soyadını gir" autoComplete={demo ? "off" : "name"} required /></label>
                  <EmailInput demo={demo} mirror />
                  <label>Öğrenci numarası<input name="studentNumber" placeholder="Okul numaranı gir" pattern="[0-9]{4,24}" inputMode="numeric" required /></label>
                  <label>Telefon<input type="tel" name="phone" placeholder="05xx xxx xx xx" autoComplete={demo ? "off" : "tel"} required /></label>
                </fieldset>
                <fieldset className="apply-fields">
                  <legend>Okulun</legend>
                  <ProgramSearch programs={options.programs} />
                  <label>Sınıf<input type="number" name="classYear" placeholder="Sınıfını gir" min={1} max={20} required /></label>
                  <label>Başvuru kategorisi<select name="categoryId" defaultValue="" required><option value="" disabled>Seçim yap</option>
                    {options.choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select></label>
                  <div className="apply-full apply-file">
                    <label htmlFor="transcript">Transkriptini yükle (PDF)</label>
                    <TranscriptInput />
                  </div>
                </fieldset>
                {!!extra.length && <fieldset className="apply-fields">
                  <legend>Oyun geliştirme</legend>
                  {extra.map(({ key, label, fieldType, required }) => (
                    <label className={fieldType === "long_text" ? "apply-full" : undefined} key={key}>
                      <span>{label}{!required && <small> · İsteğe bağlı</small>}</span>
                      {fieldType === "long_text" ? <textarea name={`custom.${key}`} required={required} maxLength={6000} rows={4} />
                        : <input name={`custom.${key}`} placeholder={fieldType === "url" ? "https://" : undefined} required={required} type={fieldType === "url" || fieldType === "email" ? fieldType
                          : fieldType === "phone" ? "tel" : fieldType === "integer" || fieldType === "decimal" ? "number" : "text"}
                          step={fieldType === "decimal" ? "any" : undefined} />}
                    </label>
                  ))}
                </fieldset>}
                <div className="apply-consent">
                  <label className="check"><input type="checkbox" name="aiConsent" aria-describedby="ai-help" />
                    <span>Başvurumun yapay zekâ ile ön puanlanmasına onay veriyorum.<small> · İsteğe bağlı</small></span></label>
                  <small id="ai-help">Yanıtların, GANO değerin, kategorin ve GitHub’daki herkese açık depoların özeti yurt dışındaki OpenAI servisine gönderilir. Adın, numaran, iletişim bilgilerin, bölümün ve transkriptin gönderilmez. Kararı hoca verir. Onay vermezsen elle puanlanırsın, bu aleyhine kullanılmaz.</small>
                </div>
                <ApplicationProgress />
              </ActionForm>
            </section>
            <details className="apply-guide">
              <summary>Başvurular nasıl değerlendirilir?</summary>
              <p>Organizatör önce öğrencilik durumunu doğrular. Asil ve yedek kararları, yayımlanan ölçütler ve kategori kontenjanı üzerinden gerekçelendirilir.</p>
              {!!selection?.criteria.length && <ul className="list">{selection.criteria.map((item) =>
                <li key={item.id}>{item.label} <small>Ağırlık %{Number(item.weight)}</small></li>)}</ul>}
              {Array.isArray(selection?.rule.classPriorityYears) && selection.rule.classPriorityYears.length > 0 &&
                <p>Sınıf bonusu · {selection.rule.classPriorityYears.join(", ")}. sınıflara +{selection.rule.classBonus} puan</p>}
              {selection?.rule.previousRejectionPriority && <p>Önceki yıllarda ret alan adaylara +{selection.rule.rejectionBonus} puan eklenir.</p>}
              <p>{demo ? "Transkriptinden yalnızca not ortalaman okunur ve değerlendiren ekibe gösterilir. PDF dosyası saklanmaz."
                : "Transkriptinden not ortalaman okunur. Dosyayı yalnızca değerlendiren ekip açabilir."} Dosya yapay zekâya gönderilmez.</p>
            </details>
          </ApplicationEmail>
        </>}
    </div>
  </Frame>;
}
