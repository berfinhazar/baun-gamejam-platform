import { eq } from "drizzle-orm";
import { Shell } from "../../../components/shell";
import { getDb } from "../../../db/client";
import { certificates, events } from "../../../db/schema";

export const dynamic = "force-dynamic";
export default async function CertificatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [record] = /^[A-Za-z0-9_-]{24}$/.test(code) ? await getDb().select({
    title: events.title, revokedAt: certificates.revokedAt, issuedAt: certificates.issuedAt,
  }).from(certificates).innerJoin(events, eq(events.id, certificates.eventId))
    .where(eq(certificates.verificationCode, code)) : [];
  return <Shell><section className="card narrow">
    <h1 className="page-title">Belge doğrulama</h1>
    {!record ? <p>Belge bulunamadı.</p> : record.revokedAt ? <p>Belge iptal edilmiş ve geçersiz.</p>
      : <><p>Belge geçerli.</p><p>{record.title} · {record.issuedAt.toLocaleDateString("tr", { timeZone: "Europe/Istanbul" })}</p></>}
  </section></Shell>;
}
