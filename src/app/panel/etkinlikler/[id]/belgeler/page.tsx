import { desc, eq } from "drizzle-orm";
import { Shell } from "../../../../../components/shell";
import { ActionForm } from "../../../../../components/action-form";
import { getDb } from "../../../../../db/client";
import { certificates, certificateTemplates } from "../../../../../db/schema";
import { EventNav } from "../../../../../components/event-nav";
import { organizerPage } from "../../../../../modules/events/guard";
import { manageCertificate } from "../../../../../modules/certificates/actions";

export default async function EventCertificates({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await organizerPage(params);
  const db = getDb();
  const [templates, issued] = await Promise.all([
    db.select().from(certificateTemplates).where(eq(certificateTemplates.eventId, id)).orderBy(desc(certificateTemplates.version)).limit(60),
    db.select().from(certificates).where(eq(certificates.eventId, id)).orderBy(desc(certificates.issuedAt)).limit(100),
  ]);
  function scope(operation: string) {
    return <><input name="eventId" type="hidden" value={id} /><input name="operation" type="hidden" value={operation} /></>;
  }
  return <Shell signedIn><h1 className="page-title">Sertifikalar</h1><EventNav id={id} current="/belgeler" /><div className="grid-cards">
    <section className="card"><h2>Şablon oluştur</h2><ActionForm action={manageCertificate} label="Şablonu kaydet">{scope("template")}
      <label>Başlık<input name="label" required /></label>
      <label>Tür<select name="kind"><option value="participant">Katılımcı</option><option value="instructor">Eğitmen</option><option value="assistant">Yardımcı eğitmen</option><option value="juror">Jüri</option><option value="award">Ödül (ilk üç takım)</option></select></label>
      <label>Katılımcı devam eşiği (%)<input name="attendance" type="number" min={0} max={100} step=".01" defaultValue={70} required /></label>
    </ActionForm></section>
    {!!templates.length && <section className="card"><h2>Belge ver</h2><ActionForm action={manageCertificate} label="Belgeleri düzenle">{scope("issue")}
      <label>Şablon<select name="templateId" required>{templates.map((item) => <option key={item.id} value={item.id}>{item.label} · v{item.version}</option>)}</select></label>
      <label>Hesap e-postası (boşsa uygun herkes)<input name="email" type="email" /></label>
    </ActionForm></section>}
    {!!issued.length && <section className="card"><h2>Düzenlenen belgeler</h2><ul className="list">{issued.map((item) => <li key={item.id}>
      {item.displayName} · {item.verificationCode}
      {item.revokedAt ? <small>İptal edilmiş</small> : <ActionForm action={manageCertificate} label="Belgeyi iptal et" confirm="Doğrulama kodu kalıcı olarak geçersiz olsun mu?">
        {scope("revoke")}<input type="hidden" name="certificateId" value={item.id} /><label>Gerekçe<input name="reason" required /></label>
      </ActionForm>}
    </li>)}</ul></section>}
  </div></Shell>;
}
