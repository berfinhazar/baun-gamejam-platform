import { beforeApplicationEnd } from "../modules/admissions/window";
import { and, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { events, eventPhases, eventThemePublications, gamePublications, games, submissions, themeVersions } from "../db/schema";

export async function getPublicEvent() {
  if (!process.env.DATABASE_URL) return null;

  const now = new Date();
  const [event] = await getDb().select({
    id: events.id, slug: events.slug, title: events.title, description: events.description, location: events.location,
    year: events.year, palette: themeVersions.palette, font: themeVersions.fontKey,
  }).from(events)
    .leftJoin(eventThemePublications, and(eq(events.id, eventThemePublications.eventId), lte(eventThemePublications.publishedAt, now)))
    .leftJoin(themeVersions, and(eq(themeVersions.id, eventThemePublications.themeVersionId), lte(themeVersions.publishedAt, now)))
    .where(eq(events.status, "published"))
    .orderBy(desc(sql<boolean>`exists (
      select 1 from ${eventPhases}
      where ${events.selectionFinalizedAt} is null and ${eventPhases.eventId} = ${events.id} and ${eventPhases.kind} = 'application'
        and ${eventPhases.visible} = true and ${eventPhases.startsAt} <= ${now.toISOString()}::timestamptz
        and ${beforeApplicationEnd(now)}
    )`), desc(events.year), desc(events.createdAt), desc(events.id))
    .limit(1);

  return event ?? null;
}

export async function getPublicShowcase(eventId?: string) {
  if (!process.env.DATABASE_URL) return { applicationOpen: false, projects: [] };
  const db = getDb();
  const now = new Date();
  const [windows, projects] = await Promise.all([
    eventId ? db.select({ id: eventPhases.id }).from(eventPhases).innerJoin(events, eq(events.id, eventPhases.eventId)).where(and(
      isNull(events.selectionFinalizedAt), eq(events.status, "published"),
      eq(eventPhases.eventId, eventId), eq(eventPhases.kind, "application"), eq(eventPhases.visible, true),
      lte(eventPhases.startsAt, now), beforeApplicationEnd(now),
    )).limit(1) : [],
    db.select({ id: games.id, slug: games.slug, eventSlug: events.slug, title: submissions.title, genre: submissions.genre })
      .from(gamePublications).innerJoin(events, eq(events.id, gamePublications.eventId))
      .innerJoin(games, eq(games.id, gamePublications.gameId)).innerJoin(submissions, eq(submissions.id, gamePublications.submissionId))
      .where(and(inArray(events.status, ["published", "archived"]), lte(gamePublications.publishedAt, now)))
      .orderBy(desc(gamePublications.publishedAt)).limit(8),
  ]);
  return { applicationOpen: windows.length > 0, projects };
}
