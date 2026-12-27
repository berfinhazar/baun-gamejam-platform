import { EditionDetails } from "../../../components/edition-details";
import { third, jamTitle, jamVenue, applicationDeadline } from "../../../modules/events/editions";
import { demoEnabled } from "../../../modules/identity/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Shell } from "../../../components/shell";
import { loadEventPage } from "../../../modules/events/public";
import { themeStyle } from "../../../theme/theme";
import "../../world.css";

export const dynamic = "force-dynamic";

const snapshot = z.object({
  title: z.string(), year: z.number(), description: z.string().optional(), location: z.string().optional(),
  jamTheme: z.string().optional(),
  games: z.array(z.object({ slug: z.string(), title: z.string(), genre: z.string() })).default([]),
  awards: z.array(z.object({ rank: z.number(), game: z.string(), category: z.string() })).default([]),
  program: z.array(z.object({ title: z.string(), startsAt: z.iso.datetime(), location: z.string() })).default([]),
  sponsors: z.array(z.object({ name: z.string() })).default([]),
});

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const page = await loadEventPage((await params).slug);
  if (!page) notFound();
  const { event } = page;
  const historical = demoEnabled() && event.slug === "demo-basvuru";
  const time = new Intl.DateTimeFormat("tr-TR", { timeZone: event.timezone, dateStyle: "short", timeStyle: "short" });
  if ("archived" in page && page.archived) {
    const data = snapshot.safeParse(page.archived.snapshot);
    if (!data.success) notFound();
    const item = data.data;
    return <Shell style={themeStyle(page.archived.palette, page.archived.fontKey)}>
      <section className="event-mast event-mast--archive"><p className="event-mast-label">Etkinlik arşivi · {item.year}</p><h1>{item.title}</h1><p>{item.location}</p><p>{item.description}</p></section>
      {item.jamTheme && <section className="card"><h2>Yarışma teması</h2><p>{item.jamTheme}</p></section>}
      <div className="grid-cards event-sections">
        {!!item.games.length && <section className="card"><h2>Oyunlar</h2><ul className="list">{item.games.map((game) =>
          <li key={game.slug}><Link className="underline" href={`/etkinlik/${event.slug}/oyun/${game.slug}`}>{game.title}</Link><small>{game.genre}</small></li>)}</ul></section>}
        {!!item.awards.length && <section className="card"><h2>Ödüller</h2><ul className="list">{item.awards.map((award, i) =>
          <li key={i}>{award.category} · {award.rank}. {award.game}</li>)}</ul></section>}
        {!!item.program.length && <section className="card"><h2>Eğitim programı</h2><ul className="list">{item.program.map((session, i) =>
          <li key={i}>{session.title}<small>{time.format(new Date(session.startsAt))} · {session.location}</small></li>)}</ul></section>}
        {!!item.sponsors.length && <section className="card"><h2>Sponsorlar</h2><ul className="list">{item.sponsors.map((sponsor, i) =>
          <li key={i}>{sponsor.name}</li>)}</ul></section>}
      </div>
      <Link className="button button-secondary" href="/arsiv">Arşive dön</Link>
    </Shell>;
  }

  return <Shell style={themeStyle(page.theme?.palette, page.theme?.fontKey ?? "space-grotesk")}>
    <section className="event-mast">
      <p className="event-mast-label">{historical ? third.dates + " · " + jamVenue : event.year + " · " + event.location}</p>
      <h1>{historical ? jamTitle : event.title}</h1>
      <p>{historical ? third.summary : event.description}</p>
      {historical && <p>Son başvuru {applicationDeadline} · Başvurular kapandı</p>}
      {page.applicationOpen && <div className="form"><Link className="world-cta" href={historical ? "/kayit" : `/etkinlik/${event.slug}/basvuru`}>{historical ? "Başvuru formu" : "Başvur"} ↗</Link></div>}
    </section>
    {historical && <EditionDetails edition={third} />}
    <div className="grid-cards event-sections">
      {!historical && event.rules && <section className="card"><h2>Kurallar</h2><p className="whitespace-pre-wrap">{event.rules}</p></section>}
      {!historical && page.jam && <section className="card"><h2>Yarışma teması</h2><p>{page.jam.theme}</p><p>Teslim · {time.format(page.jam.deadline)}</p></section>}
      {!!page.program.length && <section className="card"><h2>Eğitim programı</h2>
        <ul className="list">{page.program.map((item) => <li key={item.id}>{item.title}<small>{time.format(item.startsAt)} · {item.location}</small></li>)}</ul>
      </section>}
      {!!page.partners.length && <section className="card"><h2>Sponsorlar</h2><ul className="list">{page.partners.map((item) => <li key={item.id}>{item.name}</li>)}</ul></section>}
      {!!page.notices.length && <section className="card"><h2>Duyurular</h2><ul className="list">{page.notices.map((notice) =>
        <li key={notice.id}><strong>{notice.title}</strong><p className="whitespace-pre-wrap">{notice.body}</p></li>)}</ul></section>}
      {!!page.faqs.length && <section className="card"><h2>Sık sorulan sorular</h2>{page.faqs.map((item) => <details key={item.id}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section>}
      {!!page.publishedGames.length && <section className="card"><h2>Yayınlanan oyunlar</h2><ul className="list">{page.publishedGames.map((game) => <li key={game.id}><Link className="underline" href={`/etkinlik/${event.slug}/oyun/${game.slug}`}>{game.title}</Link><small>{game.genre}</small></li>)}</ul></section>}
      {!!page.awards.length && <section className="card"><h2>Ödüller</h2><ul className="list">{page.awards.map((entry) => <li key={entry.id}>{entry.category} · {entry.rank}. {entry.game}</li>)}</ul></section>}
    </div>
  </Shell>;
}
