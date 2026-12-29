import { desc, eq } from "drizzle-orm";
import { Shell } from "../../../../../components/shell";
import { ActionForm } from "../../../../../components/action-form";
import { getDb } from "../../../../../db/client";
import { gamePublications, games, jurySelections, submissions, teams } from "../../../../../db/schema";
import { EventNav } from "../../../../../components/event-nav";
import { organizerPage } from "../../../../../modules/events/guard";
import { packageKey, playUrl } from "../../../../../modules/jam/play";
import { publishGame } from "../../../../../modules/jam/actions";

export default async function SubmissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id, event } = await organizerPage(params);
  const rows = await getDb().select({
    id: submissions.id, title: submissions.title, version: submissions.version, description: submissions.description,
    team: teams.name, coverId: submissions.coverId, githubUrl: submissions.githubUrl, submittedAt: submissions.submittedAt,
    selected: jurySelections.submissionId, published: gamePublications.submissionId,
  }).from(submissions).innerJoin(games, eq(games.id, submissions.gameId)).innerJoin(teams, eq(teams.id, games.teamId)).leftJoin(jurySelections, eq(jurySelections.gameId, submissions.gameId))
    .leftJoin(gamePublications, eq(gamePublications.gameId, submissions.gameId))
    .where(eq(submissions.eventId, id)).orderBy(desc(submissions.submittedAt)).limit(100);
  const playable = new Set((await Promise.all(rows.map(async ({ id: submission }) => await packageKey(submission) ? submission : null))).filter((key) => key !== null));
  return <Shell signedIn><h1 className="page-title">Oyun teslimleri</h1><EventNav id={id} current="/teslimler" />
    {!rows.length && <p>Henüz oyun teslim edilmedi.</p>}
    <div className="stack">{rows.map((row) => <article className="card" key={row.id}>
      {/* Yetki denetimli adresten gelir; görsel iyileştirici bu adrese erişemez. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {row.coverId && <img className="jury-cover" src={`/api/dosya/${row.coverId}`} alt={`${row.title} kapak görseli`} loading="lazy" />}
      <h2>{row.title} · Sürüm {row.version}</h2><p className="muted">{row.team} · {row.submittedAt.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "medium", timeStyle: "short" })}</p><p>{row.description}</p>
      <p className="actions">{playable.has(row.id) && <a className="button button-secondary" href={playUrl(row.id)} target="_blank" rel="noopener noreferrer">Oyunu aç</a>}
        {row.githubUrl && <a className="underline" href={row.githubUrl} rel="noreferrer">GitHub deposu</a>}</p>
      {row.published === row.id ? <p>Yayında</p> : (row.selected === row.id || !row.selected) &&
        <ActionForm action={publishGame} label={row.selected ? "Yayınla" : "Jüri sürümü olarak kesinleştir"} confirm="Bu teslim işlemi onaylansın mı?">
          <input type="hidden" name="eventId" value={id} /><input type="hidden" name="submissionId" value={row.id} />
          <input type="hidden" name="operation" value={row.selected ? "publish" : "select"} />
        </ActionForm>}
    </article>)}</div>
  </Shell>;
}
