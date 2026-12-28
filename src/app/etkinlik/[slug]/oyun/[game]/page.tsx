import { and, eq, gt, inArray, lte } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { WorldMotion } from "../../../../../components/world-motion";
import "../../../../world.css";
import { ActionForm } from "../../../../../components/action-form";
import { getDb } from "../../../../../db/client";
import { awardCategories, events, gamePublications, games, submissionAssets, submissionMembers, submissions, submissionTechnologies } from "../../../../../db/schema";
import { vote } from "../../../../../modules/jam/actions";
import { playUrl } from "../../../../../modules/jam/play";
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
  const [[...roster], shots, technologies, awards] = await Promise.all([
    db.select({ id: submissionMembers.id, name: submissionMembers.publicName, role: submissionMembers.contribution })
      .from(submissionMembers).where(eq(submissionMembers.submissionId, item.id)),
    db.select({ id: submissionAssets.fileId }).from(submissionAssets)
      .where(and(eq(submissionAssets.submissionId, item.id), eq(submissionAssets.kind, "screenshot"))).orderBy(submissionAssets.position),
    db.select({ name: submissionTechnologies.name }).from(submissionTechnologies).where(eq(submissionTechnologies.submissionId, item.id)).orderBy(submissionTechnologies.name),
    record.events.status === "published" ? db.select().from(awardCategories).where(and(eq(awardCategories.eventId, record.events.id),
      eq(awardCategories.kind, "public_vote"), lte(awardCategories.publicVoteStartsAt, now), gt(awardCategories.publicVoteEndsAt, now))) : [],
  ]);
  const links = [["Kaynak", item.githubUrl], ["İndir", item.downloadUrl], ["Video", item.videoUrl]].flatMap(([label, url]) =>
    url && z.url({ protocol: /^https$/ }).safeParse(url).success ? [{ label, url }] : []);
  const configuredOrigin = z.url({ protocol: /^https?$/ }).safeParse(process.env.GAMES_ORIGIN);
  const gameOrigin = configuredOrigin.success ? new URL(configuredOrigin.data) : null;
  const localPreview = (process.env.APP_ENV === "test" || process.env.NODE_ENV === "development")
    && process.env.BETTER_AUTH_URL === "http://127.0.0.1:3318" && gameOrigin?.origin === "http://localhost:3319";
  const path = record.game_publications.gameEntryPath;
  const safePath = path && /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/index\.html$/i.test(path);
  const webOrigin = process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL).origin : null;
  const playable = item.artifactId ? playUrl(item.id) : safePath && gameOrigin && webOrigin && gameOrigin.origin !== webOrigin && !gameOrigin.username && !gameOrigin.password
    && (gameOrigin.protocol === "https:" || localPreview) ? new URL(path, gameOrigin.origin).href : null;

  return <div className="game-world site">
    <a className="skip-link" href="#oyun-icerigi">İçeriğe geç</a>
    <header className="world-nav">
      <Link href="/" className="world-brand"><span className="world-mark" aria-hidden="true" /> BAÜN<span>GAME JAM</span></Link>
      <nav aria-label="Oyun gezinmesi"><Link href="/#oyunlar">Oyun vitrini</Link><Link href="/arsiv">Arşiv</Link></nav>
      <Link href="/giris" className="world-login">Giriş yap ↗</Link>
    </header>
    <main id="oyun-icerigi" tabIndex={-1}>
      <section data-scroll-scene className="world-scroll world-detail-scroll">
        <div className="world-scene">
          <div className="world-art" aria-hidden="true" />
          <div className="world-grid" aria-hidden="true" />
          <div className="world-hero world-width">
            <p className="world-kicker"><span /> {item.genre} · {item.engine}</p>
            <h1 className="world-detail-title">{item.title}<span aria-hidden="true">.</span></h1>
            <p className="world-description">{item.description}</p>
            <a href={playable ? "#oyna" : "#ayrinti"} className="world-cta">{playable ? "Şimdi oyna" : "Oyun bilgileri"} <span aria-hidden="true">↓</span></a>
          </div>
        </div>
      </section>
      <div className="world-width world-section" id="ayrinti">
        {playable && <section className="world-play" id="oyna"><h2>Oyna.</h2><p className="world-description">{item.instructions}</p>
          <a className="world-text-link" href={playable} target="_blank" rel="noopener noreferrer">Yeni sekmede oyna ↗</a>
          <iframe className="world-iframe" src={playable} title={item.title} sandbox="allow-scripts" referrerPolicy="no-referrer" loading="lazy" />
        </section>}
        <div className="grid-cards">
          <section className="card"><h2>Oyun bilgileri</h2>{!playable && <><p>Bu oyun için tarayıcı sürümü kullanılamıyor.</p><p className="whitespace-pre-wrap">{item.instructions}</p></>}
            {technologies.length > 0 && <p className="muted">Teknolojiler: {technologies.map(({ name }) => name).join(", ")}</p>}
            {links.length > 0 && <div className="form">{links.map(({ label, url }) =>
              <a key={label} className="world-text-link" href={url} rel="noreferrer">{label} ↗</a>)}</div>}
            <Link href={`/etkinlik/${slug}`} className="world-text-link">Etkinlik sayfası ↗</Link>
          </section>
          {(item.coverId || shots.length > 0) && <section className="card game-gallery"><h2>Görüntüler</h2><div>
            {[...(item.coverId ? [{ id: item.coverId }] : []), ...shots].map(({ id }, index) =>
              <a key={id} href={`/api/dosya/${id}`} target="_blank" rel="noopener noreferrer">
                {/* Yetki denetimli uçtan gelen, önceden küçültülmüş WebP. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/dosya/${id}`} alt={`${item.title} ekran görüntüsü ${index + 1}`} loading="lazy" decoding="async" />
              </a>)}</div></section>}
          <section className="card"><h2>Takım</h2><ul className="list">{roster.map((entry) =>
            <li key={entry.id}>{entry.name}<small>{entry.role}</small></li>)}</ul></section>
          {awards.map((award) => <section className="card" key={award.id}><h2>{award.name}</h2><ActionForm action={vote} label="Bu oyuna oy ver">
            <input type="hidden" name="awardId" value={award.id} /><input type="hidden" name="gameId" value={item.gameId} />
          </ActionForm></section>)}
        </div>
      </div>
    </main>
    <WorldMotion />
  </div>;
}
