import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "../../../components/shell";
import { EditionDetails } from "../../../components/edition-details";
import { editions, jamVenue } from "../../../modules/events/editions";
import "../../world.css";

export default async function EditionPage({params}: {params: Promise<{year: string}>}) {
  const { year } = await params;
  const edition = editions.find(e => String(e.year) === year);
  if (!edition) notFound();
  return <Shell>
    <header className="event-mast" data-art={edition.art}>
      <Link href="/arsiv#etkinlikler">← Geçmiş etkinlikler</Link>
      <p className="event-mast-label">{edition.dates} · {jamVenue}</p>
      <h1>{edition.title}</h1>
      <p>{edition.summary}</p>
    </header>
    <EditionDetails edition={edition} />
    <Link className="world-text-link" href="/arsiv#etkinlikler">Tüm yılları gör ↗</Link>
  </Shell>;
}
