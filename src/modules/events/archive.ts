import { and, desc, eq, ilike, lte, ne } from "drizzle-orm";
import { getDb } from "../../db/client";
import { archivePublications, events, themeVersions } from "../../db/schema";
import { editions, findEditions } from "./editions";

/** Herkese açık arşiv: yıllık kamplar ve platformda arşivlenmiş etkinlikler */
export async function getArchive({ year, search = "" }: { year?: number; search?: string } = {}) {
  const db = process.env.DATABASE_URL ? getDb() : null;
  const visible = and(eq(events.status, "archived"), lte(archivePublications.publishedAt, new Date()));
  const [archived, years] = db ? await Promise.all([
    db.select({ slug: events.slug, title: events.title, year: events.year, location: events.location,
      palette: themeVersions.palette, snapshot: archivePublications.snapshot }).from(events)
      .innerJoin(archivePublications, eq(archivePublications.eventId, events.id))
      .innerJoin(themeVersions, eq(themeVersions.id, archivePublications.themeVersionId))
      .where(and(visible, year ? eq(events.year, year) : undefined,
        search ? ilike(events.title, `%${search.replace(/[\\%_]/g, "\\$&")}%`) : undefined))
      .orderBy(desc(events.year), desc(archivePublications.publishedAt)).limit(100),
    db.selectDistinct({ year: events.year }).from(events)
      .innerJoin(archivePublications, eq(archivePublications.eventId, events.id))
      .where(and(visible, ne(events.slug, "demo-arsiv"))).orderBy(desc(events.year)),
  ]) : [[], []];
  return {
    history: findEditions(year, search),
    liveArchive: archived.filter(event => event.slug !== "demo-arsiv"),
    playground: archived.some(event => event.slug === "demo-arsiv"),
    years: [...new Set([...editions, ...years].map(item => item.year))].sort((a, b) => b - a),
  };
}

export type Archive = Awaited<ReturnType<typeof getArchive>>;
