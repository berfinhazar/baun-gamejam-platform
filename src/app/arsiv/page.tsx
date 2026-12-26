import { and, desc, eq, ilike, lte } from "drizzle-orm";
import Link from "next/link";
import type { CSSProperties } from "react";
import { getDb } from "../../db/client";
import { archivePublications, events, themeVersions } from "../../db/schema";
import { parsePalette } from "../../theme/tokens";
import "../world.css";

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ year?: string; q?: string }> }) {
  const { year: raw, q } = await searchParams;
  const year = typeof raw === "string" && /^\d{4}$/.test(raw) ? Number(raw) : undefined;
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const db = process.env.DATABASE_URL ? getDb() : null;
  const now = new Date();
  const visible = and(eq(events.status, "archived"), lte(archivePublications.publishedAt, now));
  const [archived, years] = db ? await Promise.all([
    db.select({ slug: events.slug, title: events.title, year: events.year, location: events.location,
      description: events.description, palette: themeVersions.palette, snapshot: archivePublications.snapshot }).from(events)
      .innerJoin(archivePublications, eq(archivePublications.eventId, events.id))
      .innerJoin(themeVersions, eq(themeVersions.id, archivePublications.themeVersionId))
      .where(and(visible, year ? eq(events.year, year) : undefined,
        search ? ilike(events.title, `%${search.replace(/[\\%_]/g, "\\$&")}%`) : undefined))
      .orderBy(desc(events.year), desc(archivePublications.publishedAt)).limit(100),
    db.selectDistinct({ year: events.year }).from(events)
      .innerJoin(archivePublications, eq(archivePublications.eventId, events.id))
      .where(visible).orderBy(desc(events.year)),
  ]) : [[], []];

  return <div className="game-world archive-world">
    <a href="#arsiv-icerigi" className="skip-link">İçeriğe geç</a>
    <header className="world-nav">
      <Link href="/" className="world-brand"><span className="world-mark" aria-hidden="true" /> BAÜN<span>GAME JAM</span></Link>
      <nav aria-label="Ana gezinme"><Link href="/#program">Program</Link><Link href="/#oyunlar">Oyunlar</Link><Link href="/arsiv" aria-current="page">Arşiv</Link></nav>
      <Link href="/giris" className="world-login">Giriş yap ↗</Link>
    </header>
    <main id="arsiv-icerigi" tabIndex={-1}>
      <section className="archive-mast">
        <div className="world-width archive-intro">
          <p className="world-kicker"><span /> BAÜN GAME JAM</p>
          <h1>Etkinlik <em>arşivi.</em></h1>
          <p>Geçmiş kampları, oyunları ve yarışma sonuçlarını keşfet.</p>
          <a className="world-text-link" href="#etkinlikler">Etkinliklere in ↓</a>
        </div>
      </section>
      <section className="world-width archive-list" id="etkinlikler" aria-labelledby="archive-heading">
        <h2 id="archive-heading">Geçmiş etkinlikler</h2>
        <form className="archive-filters" action="/arsiv">
          <label>Etkinlik adı<input type="search" name="q" defaultValue={search} maxLength={100} placeholder="Etkinliklerde ara" /></label>
          <label>Yıl<select name="year" defaultValue={year ?? ""}><option value="">Tüm yıllar</option>
            {!years.some((item) => item.year === year) && year && <option value={year}>{year}</option>}
            {years.map((item) => <option key={item.year} value={item.year}>{item.year}</option>)}</select></label>
          <button className="world-cta">Filtrele <span aria-hidden="true">↗</span></button>
          {(search || year) && <Link className="world-text-link" href="/arsiv">Temizle</Link>}
        </form>
        {archived.length > 0 ? <ul className="archive-grid">
          {archived.map((event) => {
            const palette = parsePalette(event.palette);
            const snapshot = event.snapshot;
            const count = typeof snapshot === "object" && snapshot !== null && "games" in snapshot && Array.isArray(snapshot.games) ? snapshot.games.length : 0;
            return <li key={event.slug}>
              <Link className="archive-card" style={{ "--archive-accent": palette?.accent ?? "#ffd191" } as CSSProperties} href={`/etkinlik/${event.slug}`}>
                <span className="archive-card-art" aria-hidden="true" />
                <span className="archive-card-year">{event.year}</span>
                <div className="archive-card-info">
                  <p>{event.location}{count > 0 ? ` · ${count} oyun` : ""}</p>
                  <h3>{event.title}</h3>
                  <span className="archive-card-action">Etkinliği aç <span aria-hidden="true">↗</span></span>
                </div>
              </Link>
            </li>;
          })}
        </ul> : <div className="archive-no-results">
          <strong>{search || year ? "Bu filtrelere uyan etkinlik yok." : "Henüz arşivlenmiş etkinlik yok."}</strong>
          {search || year
            ? <Link className="world-text-link" href="/arsiv">Tüm etkinlikleri göster</Link>
            : <Link className="world-text-link" href="/#program">Güncel programı incele</Link>}
        </div>}
      </section>
    </main>
    <footer className="world-footer world-width"><span>BAÜN GAME JAM</span><Link href="/#oyunlar">Oyun vitrini ↗</Link></footer>
  </div>;
}
