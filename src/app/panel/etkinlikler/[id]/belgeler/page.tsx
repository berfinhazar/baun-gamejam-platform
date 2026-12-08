import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Shell } from "../../../../../components/shell";
import { ActionForm } from "../../../../../components/action-form";
import { getDb } from "../../../../../db/client";
import { certificates, certificateTemplates } from "../../../../../db/schema";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";
import { manageCertificate } from "../../../../../modules/certificates/actions";

export default async function EventCertificates({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();
  const db = getDb();
  const [templates, issued] = await Promise.all([
    db.select().from(certificateTemplates).where(eq(certificateTemplates.eventId, id)).orderBy(desc(certificateTemplates.version)).limit(60),
    db.select().from(certificates).where(eq(certificates.eventId, id)).orderBy(desc(certificates.issuedAt)).limit(100),
  ]);
  function scope(operation: string) {
    return <><input name="eventId" type="hidden" value={id} /><input name="operation" type="hidden" value={operation} /></>;
  }
  return <Shell signedIn><h1 className="page-title">Sertifikalar</h1><div className="grid-cards">
    <section className="card"><h2>Şablon oluştur</h2><ActionForm action={manageCertificate} label="Şablonu kaydet">{scope("template")}
      <label>Başlık<input name="label" required /></label>
      <label>Tür<select name="kind"><option value="participant">Katılımcı</option><option value="instructor">Eğitmen</option><option value="assistant">Yardımcı eğitmen</option><option value="juror">Jüri</option></select></label>
      <label>Katılımcı devam eşiği (%)<input name="attendance" type="number" min={0} max={100} step=".01" required /></label>
    </ActionForm></section>
    {!!templates.length && <section className="card"><h2>Belge düzenle</h2><ActionForm action={manageCertificate} label="Belgeyi düzenle">{scope("issue")}
      <label>Şablon<select name="templateId" required>{templates.map((item) => <option key={item.id} value={item.id}>{item.label} · v{item.version}</option>)}</select></label>
      <label>Hesap e-postası<input name="email" type="email" required /></label>
    </ActionForm></section>}
    {!!issued.length && <section className="card"><h2>Düzenlenen belgeler</h2><ul className="list">{issued.map((item) => <li key={item.id}>
      {item.displayName} · {item.verificationCode}
      {item.revokedAt ? <small>İptal edilmiş</small> : <ActionForm action={manageCertificate} label="Belgeyi iptal et" confirm="Doğrulama kodu kalıcı olarak geçersiz olsun mu?">
        {scope("revoke")}<input type="hidden" name="certificateId" value={item.id} /><label>Gerekçe<input name="reason" required /></label>
      </ActionForm>}
    </li>)}</ul></section>}
  </div></Shell>;
}
