import { courseForm } from "../admissions/window";
import { and, asc, desc, eq, inArray, lte } from "drizzle-orm";
import { getDb } from "../../db/client";
import {
  announcements, archivePublications, awardCategories, awardResults, eventFaqs, eventPeople, eventPhases, events, eventThemePublications,
  files, gamePublications, games, jamSettings, mediaAssets, mediaPosts, sponsors, submissions, themeVersions, trainingSessions,
} from "../../db/schema";

/** `preview` yalnızca sayfayı açan kişinin organizatör yetkisi denetlendikten sonra true gönderilir. */
export async function loadEventPage(slug: string, preview = false) {
  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.slug, slug));
  if (!event || (event.status === "draft" && !preview)) return null;
  const now = new Date();
  if (event.status === "archived") {
    const [archived] = await db.select({
      snapshot: archivePublications.snapshot, palette: themeVersions.palette, fontKey: themeVersions.fontKey, layout: themeVersions.homepageLayout,
      logoKey: themeVersions.logoKey, coverKey: themeVersions.coverKey, backgroundKey: themeVersions.backgroundKey,
    }).from(archivePublications).innerJoin(themeVersions, eq(themeVersions.id, archivePublications.themeVersionId))
      .where(and(eq(archivePublications.eventId, event.id), lte(archivePublications.publishedAt, now)));
    if (!archived) return null;
    // Medya anlık okunur: arşivden sonra gizlenen gönderi sayfadan da düşer. Yalnızca herkese açık gönderiler gelir.
    const media = await db.select({ id: mediaAssets.id, caption: mediaPosts.caption, mime: files.mimeType }).from(mediaAssets)
      .innerJoin(mediaPosts, eq(mediaPosts.id, mediaAssets.postId)).innerJoin(files, eq(files.id, mediaAssets.fileId))
      .where(and(eq(mediaPosts.eventId, event.id), eq(mediaPosts.visibility, "public"), eq(mediaPosts.state, "published"),
        eq(files.scanState, "clean"), inArray(files.mimeType, ["image/webp", "video/mp4"])))
      .orderBy(asc(mediaPosts.createdAt), asc(mediaAssets.position)).limit(24);
    return { event, archived, media } as const;
  }

  const [[published], [draft], people, phases, program, partners, faqs, [jam], publishedGames, awards, notices] = await Promise.all([
    db.select({ palette: themeVersions.palette, fontKey: themeVersions.fontKey, layout: themeVersions.homepageLayout,
      logoKey: themeVersions.logoKey, coverKey: themeVersions.coverKey, backgroundKey: themeVersions.backgroundKey }).from(eventThemePublications)
      .innerJoin(themeVersions, eq(themeVersions.id, eventThemePublications.themeVersionId))
      .where(and(eq(eventThemePublications.eventId, event.id), lte(eventThemePublications.publishedAt, now), lte(themeVersions.publishedAt, now))),
    preview ? db.select({ palette: themeVersions.palette, fontKey: themeVersions.fontKey, layout: themeVersions.homepageLayout,
      logoKey: themeVersions.logoKey, coverKey: themeVersions.coverKey, backgroundKey: themeVersions.backgroundKey }).from(themeVersions)
      .where(eq(themeVersions.eventId, event.id)).orderBy(desc(themeVersions.version)).limit(1) : [],
    db.select({ id: eventPeople.id, name: eventPeople.publicName, role: eventPeople.roleLabel, bio: eventPeople.bio }).from(eventPeople)
      .where(eq(eventPeople.eventId, event.id)).orderBy(asc(eventPeople.position)).limit(60),
    db.select().from(eventPhases).where(and(eq(eventPhases.eventId, event.id), eq(eventPhases.visible, true))),
    db.select({ id: trainingSessions.id, title: trainingSessions.title, startsAt: trainingSessions.startsAt, location: trainingSessions.location })
      .from(trainingSessions).where(eq(trainingSessions.eventId, event.id)).orderBy(asc(trainingSessions.startsAt)).limit(100),
    db.select({ id: sponsors.id, name: sponsors.name, url: sponsors.url, logoId: sponsors.logoId }).from(sponsors).where(eq(sponsors.eventId, event.id)).limit(100),
    db.select({ id: eventFaqs.id, question: eventFaqs.question, answer: eventFaqs.answer }).from(eventFaqs)
      .where(eq(eventFaqs.eventId, event.id)).orderBy(asc(eventFaqs.position)).limit(100),
    db.select({ theme: jamSettings.theme, deadline: jamSettings.deadline }).from(jamSettings)
      .where(and(eq(jamSettings.eventId, event.id), lte(jamSettings.revealAt, now))),
    db.select({ id: games.id, slug: games.slug, title: submissions.title, genre: submissions.genre }).from(gamePublications)
      .innerJoin(games, eq(games.id, gamePublications.gameId)).innerJoin(submissions, eq(submissions.id, gamePublications.submissionId))
      .where(and(eq(gamePublications.eventId, event.id), lte(gamePublications.publishedAt, now))).orderBy(desc(gamePublications.publishedAt)).limit(100),
    db.select({ id: awardResults.id, rank: awardResults.rank, game: submissions.title, category: awardCategories.name }).from(awardResults)
      .innerJoin(awardCategories, eq(awardCategories.id, awardResults.awardId))
      .innerJoin(gamePublications, eq(gamePublications.gameId, awardResults.gameId))
      .innerJoin(submissions, eq(submissions.id, gamePublications.submissionId))
      .where(and(eq(awardResults.eventId, event.id), lte(awardResults.publishedAt, now), lte(awardCategories.resultsAt, now), lte(gamePublications.publishedAt, now)))
      .orderBy(asc(awardResults.rank)).limit(100),
    db.select({ id: announcements.id, title: announcements.title, body: announcements.body }).from(announcements)
      .where(and(eq(announcements.eventId, event.id), eq(announcements.public, true), lte(announcements.publishAt, now)))
      .orderBy(desc(announcements.publishAt)).limit(20),
  ]);
  const applicationOpen = !event.selectionFinalizedAt && phases.some(({ kind, startsAt, endsAt }) => kind === "application" && startsAt <= now && (endsAt > now || courseForm(event)));
  return { event, people, theme: draft ?? published, phases, program, partners, faqs, jam, publishedGames, awards, notices, applicationOpen } as const;
}
