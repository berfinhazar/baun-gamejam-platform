import { and, desc, eq, ilike, lte } from "drizzle-orm";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { getDb } from "../../db/client";
import { archivePublications, events } from "../../db/schema";

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ year?: string; q?: string }> }) {
  const { year: raw, q } = await searchParams;
  const year = typeof raw === "string" && /^\d{4}$/.test(raw) ? Number(raw) : undefined;
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const archived = await getDb().select({ slug: events.slug, title: events.title, year: events.year }).from(events)
    .innerJoin(archivePublications, eq(archivePublications.eventId, events.id))
    .where(and(eq(events.status, "archived"), lte(archivePublications.publishedAt, new Date()), year ? eq(events.year, year) : undefined,
      search ? ilike(events.title, `%${search.replace(/[\\%_]/g, "\\$&")}%`) : undefined))
    .orderBy(desc(events.year), desc(archivePublications.publishedAt)).limit(100);
  return <Shell>
    <h1 className="page-title">Etkinlik arşivi</h1>
    <form className="form"><label>Etkinlik adı<input name="q" defaultValue={search} maxLength={100} /></label>
      <label>Yıl<input type="number" name="year" min={2000} max={9999} defaultValue={year} /></label><button className="button">Ara</button>
    </form>
    {archived.length ? <ul className="list">{archived.map((event) => <li key={event.slug}><Link href={`/etkinlik/${event.slug}`} className="underline">{event.title} · {event.year}</Link></li>)}</ul> : <p>Arşiv kaydı bulunamadı.</p>}
  </Shell>;
}
