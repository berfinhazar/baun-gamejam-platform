import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Shell } from "../../../../../components/shell";
import { ActionForm } from "../../../../../components/action-form";
import { getDb } from "../../../../../db/client";
import { awardCategories, juryRubrics, jurySelections, submissions } from "../../../../../db/schema";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";
import { juryAdmin } from "../../../../../modules/jam/jury";

export default async function EventJuryPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();
  const db = getDb();
  const [awards, selections, rubrics] = await Promise.all([
    db.select().from(awardCategories).where(eq(awardCategories.eventId, id)),
    db.select({ id: jurySelections.id, title: submissions.title }).from(jurySelections).innerJoin(submissions, eq(submissions.id, jurySelections.submissionId)).where(eq(jurySelections.eventId, id)),
    db.select({ id: juryRubrics.id, title: awardCategories.name }).from(juryRubrics).innerJoin(awardCategories, eq(awardCategories.id, juryRubrics.awardId)).where(eq(juryRubrics.eventId, id)),
  ]);
  function scope(operation: string) {
    return <><input name="eventId" type="hidden" value={id} /><input name="operation" type="hidden" value={operation} /></>;
  }
  return <Shell signedIn><h1 className="page-title">Jüri ve sonuçlar</h1><div className="grid-cards">
    <section className="card"><h2>Kriter oluştur</h2><ActionForm action={juryAdmin} label="Jüri kategorisini kaydet">{scope("rubric")}
      <label>Kategori adı<input name="name" required /></label>
      <label>Sonuç açıklama zamanı (ISO)<input name="resultsAt" required placeholder="2027-01-05T15:00:00+03:00" /></label>
      <label>Kriterler (JSON, ağırlık toplamı 100)<textarea name="criteria" required placeholder='[{"label":"Oynanış","weight":100,"min":0,"max":10}]' /></label>
    </ActionForm></section>
    {!!rubrics.length && !!selections.length && <section className="card"><h2>Jüri ata</h2><ActionForm action={juryAdmin} label="Atamayı kaydet">{scope("assignment")}
      <label>Jüri e-postası<input name="email" type="email" required /></label>
      <label>Oyun<select name="selectionId">{selections.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      <label>Kategori<select name="rubricId">{rubrics.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
    </ActionForm></section>}
    {!!awards.length && <section className="card"><h2>Sonuçları hesapla</h2><ActionForm action={juryAdmin} label="Sonuçları kesinleştir" confirm="Kategori sıralaması kesinleşsin mi?">{scope("results")}
      <label>Kategori<select name="awardId">{awards.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
    </ActionForm></section>}
  </div></Shell>;
}
