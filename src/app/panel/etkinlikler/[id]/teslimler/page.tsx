import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Shell } from "../../../../../components/shell";
import { ActionForm } from "../../../../../components/action-form";
import { getDb } from "../../../../../db/client";
import { gamePublications, jurySelections, submissions } from "../../../../../db/schema";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";
import { publishGame } from "../../../../../modules/jam/actions";

export default async function SubmissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();
  const rows = await getDb().select({
    id: submissions.id, title: submissions.title, version: submissions.version, description: submissions.description,
    selected: jurySelections.submissionId, published: gamePublications.submissionId,
  }).from(submissions).leftJoin(jurySelections, eq(jurySelections.gameId, submissions.gameId))
    .leftJoin(gamePublications, eq(gamePublications.gameId, submissions.gameId))
    .where(eq(submissions.eventId, id)).orderBy(desc(submissions.submittedAt)).limit(100);
  return <Shell signedIn><h1 className="page-title">Oyun teslimleri</h1>
    {!rows.length && <p>Henüz oyun teslim edilmedi.</p>}
    <div className="stack">{rows.map((row) => <article className="card" key={row.id}>
      <h2>{row.title} · Sürüm {row.version}</h2><p>{row.description}</p>
      {row.published === row.id ? <p>Yayında</p> : (row.selected === row.id || !row.selected) &&
        <ActionForm action={publishGame} label={row.selected ? "Yayınla" : "Jüri sürümü olarak kesinleştir"} confirm="Bu teslim işlemi onaylansın mı?">
          <input type="hidden" name="eventId" value={id} /><input type="hidden" name="submissionId" value={row.id} />
          <input type="hidden" name="operation" value={row.selected ? "publish" : "select"} />
        </ActionForm>}
    </article>)}</div>
  </Shell>;
}
