import { eq } from "drizzle-orm";
import { ActionForm } from "../../../../../components/action-form";
import { AuditList } from "../../../../../components/audit-list";
import { EventNav } from "../../../../../components/event-nav";
import { ScopeFields } from "../../../../../components/scope-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { retentionPolicies } from "../../../../../db/schema";
import { organizerPage } from "../../../../../modules/events/guard";
import { auditTrail } from "../../../../../modules/operations/audit";
import { saveRetention } from "../../../../../modules/privacy/actions";
import { retentionCategories } from "../../../../../modules/privacy/retention";

export default async function EventAudit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; sayfa?: string }> }) {
  const { id } = await organizerPage(params);
  const search = await searchParams;
  const query = typeof search.q === "string" ? search.q : "";
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(search.sayfa)) || 1));
  const [trail, policies] = await Promise.all([auditTrail({ eventId: id, query, page }), getDb().select().from(retentionPolicies).where(eq(retentionPolicies.eventId, id))]);
  return <Shell signedIn><h1 className="page-title">Denetim ve veri saklama</h1><EventNav id={id} current="/denetim" />
    <AuditList trail={trail} base={`/panel/etkinlikler/${id}/denetim`} query={query} page={page} />
    <section className="card"><h2>Kişisel veri saklama süreleri</h2><p>Süre, etkinliğin son aşaması bitince başlar. Dolduğunda silme işlemi otomatik yapılır ve geri alınamaz. Süre girilmeyen veri silinmez.</p>
      <div className="grid-cards">{Object.entries(retentionCategories).map(([key, category]) => {
        const saved = policies.find((row) => row.category === key);
        return <div key={key}><h3>{category.label}</h3><p className="muted">{category.effect}</p>
          <ActionForm action={saveRetention} label={saved ? "Süreyi değiştir" : "Süreyi başlat"} confirm="Süre dolduğunda bu veriler kalıcı olarak silinecek. Kaydedilsin mi?"><ScopeFields eventId={id} category={key} />
            <label>Gün<input name="retainDays" type="number" min={30} max={3650} defaultValue={saved?.retainDays ?? category.days} required /></label></ActionForm>
          <p className="muted">{saved ? `${saved.retainDays} gün sonra silinecek.` : "Henüz tanımlanmadı."}</p></div>;
      })}</div></section>
  </Shell>;
}
