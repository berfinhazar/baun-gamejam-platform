import Link from "next/link";
import type { CSSProperties } from "react";
import type { Archive } from "../modules/events/archive";
import { parsePalette } from "../theme/tokens";

/** Geçmiş etkinliklerin kartları; arşiv sayfası ve ana sayfa aynı listeyi kullanır. */
export function ArchiveGrid({ history, liveArchive }: Pick<Archive, "history" | "liveArchive">) {
  return <ul className="archive-grid">
    {history.map(edition => <li key={edition.year}>
      <Link className="archive-card" data-art={edition.art} href={`/arsiv/${edition.year}`}>
        <span className="archive-card-art" aria-hidden="true" />
        <span className="archive-card-year">{edition.year}</span>
        <div className="archive-card-info">
          <p>{edition.dates}</p>
          <h3>{edition.title}</h3>
          <p>{edition.highlight}</p>
          <span className="archive-card-action">Etkinliği incele ↗</span>
        </div>
      </Link>
    </li>)}
    {liveArchive.map((event) => {
      const palette = parsePalette(event.palette);
      const snapshot = event.snapshot;
      const count = typeof snapshot === "object" && snapshot !== null && "games" in snapshot && Array.isArray(snapshot.games) ? snapshot.games.length : 0;
      return <li key={event.slug}>
        <Link className="archive-card" style={{ "--archive-accent": palette?.accent ?? "#e8b968" } as CSSProperties} href={`/etkinlik/${event.slug}`}>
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
  </ul>;
}
