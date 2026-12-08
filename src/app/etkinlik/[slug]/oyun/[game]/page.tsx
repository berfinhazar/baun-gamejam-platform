import { and, eq, gt, inArray, lte } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Shell } from "../../../../../components/shell";
import { ActionForm } from "../../../../../components/action-form";
import { getDb } from "../../../../../db/client";
import { awardCategories, events, gamePublications, games, submissionMembers, submissions } from "../../../../../db/schema";
import { vote } from "../../../../../modules/jam/actions";
import { z } from "zod";

export const dynamic = "force-dynamic";
export default async function GamePage({ params }: { params: Promise<{ slug: string; game: string }> }) {
  const { slug, game } = await params;
  const db = getDb();
  const now = new Date();
  const [record] = await db.select().from(gamePublications).innerJoin(events, eq(events.id, gamePublications.eventId))
    .innerJoin(games, eq(games.id, gamePublications.gameId)).innerJoin(submissions, eq(submissions.id, gamePublications.submissionId))
    .where(and(eq(events.slug, slug), eq(games.slug, game), inArray(events.status, ["published", "archived"]), lte(gamePublications.publishedAt, now)));
  if (!record) notFound();
  const item = record.submissions;
  const [[...roster], awards] = await Promise.all([
    db.select({ id: submissionMembers.id, name: submissionMembers.publicName, role: submissionMembers.contribution })
      .from(submissionMembers).where(eq(submissionMembers.submissionId, item.id)),
    record.events.status === "published" ? db.select().from(awardCategories).where(and(eq(awardCategories.eventId, record.events.id),
      eq(awardCategories.kind, "public_vote"), lte(awardCategories.publicVoteStartsAt, now), gt(awardCategories.publicVoteEndsAt, now))) : [],
  ]);
  const links = [["Kaynak", item.githubUrl], ["İndir", item.downloadUrl], ["Video", item.videoUrl]].flatMap(([label, url]) =>
    url && z.url({ protocol: /^https$/ }).safeParse(url).success ? [{ label, url }] : []);
  const gamesOrigin = process.env.GAMES_ORIGIN;
  const path = record.game_publications.gameEntryPath;
  const safePath = path && /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/index\.html$/i.test(path);
  return <Shell><h1 className="page-title">{item.title}</h1><p>{item.genre} · {item.engine}</p>
    <p className="whitespace-pre-wrap">{item.description}</p><div className="grid-cards">
      <section className="card"><h2>Oynanış talimatları</h2><p className="whitespace-pre-wrap">{item.instructions}</p>
        <div className="form">{links.map(({ label, url }) => <a key={label} className="button button-secondary" href={url} rel="noreferrer">{label}</a>)}</div>
        {safePath && gamesOrigin && /^https:\/\/[a-z0-9.-]+$/i.test(gamesOrigin) && new URL(gamesOrigin).origin !== process.env.BETTER_AUTH_URL &&
          <details><summary>Oyunu aç</summary><iframe className="w-full aspect-video" src={new URL(path, gamesOrigin).href} title={item.title} sandbox="allow-scripts" referrerPolicy="no-referrer" loading="lazy" /></details>}
      </section><section className="card"><h2>Takım</h2><ul className="list">{roster.map((entry) => <li key={entry.id}>{entry.name}<small>{entry.role}</small></li>)}</ul></section>
      {awards.map((award) => <section className="card" key={award.id}><h2>{award.name}</h2><ActionForm action={vote} label="Bu oyuna oy ver">
        <input type="hidden" name="awardId" value={award.id} /><input type="hidden" name="gameId" value={item.gameId} />
      </ActionForm></section>)}
    </div>
  </Shell>;
}
