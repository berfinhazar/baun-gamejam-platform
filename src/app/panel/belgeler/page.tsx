import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "../../../components/shell";
import { getDb } from "../../../db/client";
import { certificates, certificateTemplates, events } from "../../../db/schema";
import { getActor } from "../../../modules/identity/access";

export default async function MyCertificates() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const list = await getDb().select({ id: certificates.id, code: certificates.verificationCode, revoked: certificates.revokedAt,
    event: events.title, title: certificateTemplates.label }).from(certificates)
    .innerJoin(events, eq(events.id, certificates.eventId)).innerJoin(certificateTemplates, eq(certificateTemplates.id, certificates.templateId))
    .where(eq(certificates.userId, actor.userId)).orderBy(desc(certificates.issuedAt)).limit(100);
  return <Shell signedIn><h1 className="page-title">Belgelerim</h1>
    {list.length ? <ul className="list">{list.map((item) => <li key={item.id}>{item.title} · {item.event}
      {item.revoked ? <small>İptal edilmiş</small> : <small><a className="underline mr-4" href={`/api/sertifika/${item.id}`}>PDF indir</a>
        <a className="underline" href={`/sertifika/${item.code}`}>Doğrulama sayfası</a></small>}</li>)}</ul> : <p>Belge bulunamadı.</p>}
  </Shell>;
}
