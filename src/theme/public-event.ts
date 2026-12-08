import { and, desc, eq, lte } from "drizzle-orm";
import { getDb } from "../db/client";
import { events, eventThemePublications, themeVersions } from "../db/schema";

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
    .orderBy(desc(events.year), desc(events.createdAt), desc(events.id))
    .limit(1);

  return event ?? null;
}
