import { EditionDetails } from "../../../components/edition-details";
import { third, jamTitle, jamVenue, applicationDeadline } from "../../../modules/events/editions";
import { demoEnabled } from "../../../modules/identity/demo";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Countdown } from "../../../components/countdown";
import { Shell } from "../../../components/shell";
import { loadEventPage } from "../../../modules/events/public";
import { getDb } from "../../../db/client";
import { events } from "../../../db/schema";
import { sectionOrder, type PageSection } from "../../../modules/events/sections";
import { getActor } from "../../../modules/identity/access";
import { canAccess } from "../../../modules/identity/policy";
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
  people: z.array(z.object({ name: z.string(), role: z.string() })).default([]),
  teams: z.array(z.object({ name: z.string(), members: z.number() })).default([]),
  stats: z.object({ applications: z.number(), participants: z.number(), trainingMinutes: z.number() }).optional(),
});

const phaseNames = { application: "Başvuru", training: "Eğitim", jam: "Yarışma", results: "Sonuç" };

/** Tema görselleri files tablosundaki kimlikle gelir. Kimlik biçiminde olmayan değer adrese yazılmaz. */
function artwork(key: string | null | undefined) {
  return z.uuid().safeParse(key).success ? `/api/dosya/${key}` : undefined;
}

function cover(key: string | null | undefined): CSSProperties | undefined {
  const url = artwork(key);
  return url ? { backgroundImage: `linear-gradient(90deg, #101417e8, #101417af 56%, #10141755), url("${url}")` } : undefined;
}

async function mayPreview(slug: string) {
  const actor = await getActor(await headers());
  if (!actor) return false;
  const [event] = await getDb().select({ id: events.id }).from(events).where(eq(events.slug, slug));
  return Boolean(event) && canAccess(actor, { kind: "event", eventId: event.id });
}

export default async function EventPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ onizleme?: string }> }) {
  const { slug } = await params;
  const preview = (await searchParams).onizleme === "1" && await mayPreview(slug);
  const page = await loadEventPage(slug, preview);
  if (!page) notFound();
  const { event } = page;
  const historical = demoEnabled() && event.slug === "demo-basvuru";
  const time = new Intl.DateTimeFormat("tr-TR", { timeZone: event.timezone, dateStyle: "short", timeStyle: "short" });
  if ("archived" in page && page.archived) {
    const data = snapshot.safeParse(page.archived.snapshot);
    if (!data.success) notFound();
    const item = data.data;
    return <Shell style={themeStyle(page.archived.palette, page.archived.fontKey)}>
      <section className="event-mast event-mast--archive" style={cover(page.archived.coverKey)}><p className="event-mast-label">Etkinlik arşivi · {item.year}</p><h1>{item.title}</h1><p>{item.location}</p><p>{item.description}</p></section>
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
        {!!item.people.length && <section className="card"><h2>Ekip ve jüri</h2><ul className="list">{item.people.map((person, i) =>
          <li key={i}>{person.name}<small>{person.role}</small></li>)}</ul></section>}
        {!!item.teams.length && <section className="card"><h2>Takımlar</h2><ul className="list">{item.teams.map((team, i) =>
          <li key={i}>{team.name}<small>{team.members} üye</small></li>)}</ul></section>}
        {item.stats && <section className="card"><h2>Sayılarla etkinlik</h2><ul className="list">
          <li>{item.stats.applications} başvuru</li><li>{item.stats.participants} katılımcı</li>
          <li>{(item.stats.trainingMinutes / 60).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} saat eğitim</li></ul></section>}
      </div>
      {!!page.media.length && <section aria-labelledby="fotograflar"><h2 id="fotograflar">Fotoğraflar ve videolar</h2>
        <div className="archive-photos">{page.media.map(({ id, caption, mime }) => <figure key={id}>
          {mime === "video/mp4" ? <video controls preload="metadata" src={`/panel/duvar/medya?id=${id}`} aria-label={caption} />
            : <Image src={`/panel/duvar/medya?id=${id}`} alt={caption} width={600} height={400} unoptimized loading="lazy" />}
          <figcaption>{caption}</figcaption></figure>)}</div></section>}
      <Link className="button button-secondary" href="/arsiv">Arşive dön</Link>
    </Shell>;
  }

  const now = new Date();
  const running = page.phases.find(({ kind, startsAt, endsAt }) => kind === "application" && startsAt <= now && endsAt > now);
  const jamStart = page.phases.find(({ kind, startsAt }) => kind === "jam" && startsAt > now);
  const milestone = page.jam && page.jam.deadline > now ? { until: page.jam.deadline, label: "Oyun teslimine kalan süre" }
    : page.applicationOpen && running ? { until: running.endsAt, label: "Başvurunun kapanmasına kalan süre" }
      : jamStart ? { until: jamStart.startsAt, label: "Yarışmanın başlamasına kalan süre" } : null;
  const logo = artwork(page.theme?.logoKey);
  const background = artwork(page.theme?.backgroundKey);
  const sections: Record<PageSection, ReactNode> = {
    rules: !historical && event.rules && <section className="card"><h2>Kurallar</h2><p className="whitespace-pre-wrap">{event.rules}</p></section>,
    theme: !historical && page.jam && <section className="card"><h2>Yarışma teması</h2><p>{page.jam.theme}</p><p>Teslim · {time.format(page.jam.deadline)}</p></section>,
    program: !!page.program.length && <section className="card"><h2>Eğitim programı</h2>
      <ul className="list">{page.program.map((item) => <li key={item.id}>{item.title}<small>{time.format(item.startsAt)} · {item.location}</small></li>)}</ul></section>,
    people: !!page.people.length && <section className="card"><h2>Eğitmenler ve jüri</h2>
      <ul className="list">{page.people.map((person) => <li key={person.id}>{person.name}<small>{person.role}{person.bio && ` · ${person.bio}`}</small></li>)}</ul></section>,
    sponsors: !!page.partners.length && <section className="card"><h2>Sponsorlar</h2><ul className="list">{page.partners.map((item) => <li key={item.id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {artwork(item.logoId) && <img className="event-logo" src={artwork(item.logoId)} alt="" loading="lazy" />}
      {item.url ? <a className="underline" href={item.url} rel="noreferrer">{item.name}</a> : item.name}</li>)}</ul></section>,
    notices: !!page.notices.length && <section className="card"><h2>Duyurular</h2><ul className="list">{page.notices.map((notice) =>
      <li key={notice.id}><strong>{notice.title}</strong><p className="whitespace-pre-wrap">{notice.body}</p></li>)}</ul></section>,
    faqs: !!page.faqs.length && <section className="card"><h2>Sık sorulan sorular</h2>{page.faqs.map((item) => <details key={item.id}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section>,
    games: !!page.publishedGames.length && <section className="card"><h2>Yayınlanan oyunlar</h2><ul className="list">{page.publishedGames.map((game) => <li key={game.id}><Link className="underline" href={`/etkinlik/${event.slug}/oyun/${game.slug}`}>{game.title}</Link><small>{game.genre}</small></li>)}</ul></section>,
    awards: !!page.awards.length && <section className="card"><h2>Ödüller</h2><ul className="list">{page.awards.map((entry) => <li key={entry.id}>{entry.category} · {entry.rank}. {entry.game}</li>)}</ul></section>,
  };

  return <Shell style={themeStyle(page.theme?.palette, page.theme?.fontKey ?? "space-grotesk")}>
    {preview && <p className="review-hints" role="status">Ön izleme. Bu sayfayı yalnızca organizatörler görür. Kaydedilen son tema ve düzen gösteriliyor.</p>}
    <section className="event-mast" style={cover(page.theme?.coverKey)}>
      {/* Logo yüklenirken yeniden kodlanmış WebP dosyasıdır; ek boyutlandırma gerekmez. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo && <img className="event-logo" src={logo} alt={`${event.title} logosu`} />}
      <p className="event-mast-label">{historical ? third.dates + " · " + jamVenue : event.year + " · " + event.location}</p>
      <h1>{historical ? jamTitle : event.title}</h1>
      <p>{historical ? third.summary : event.description}</p>
      {historical && <p>Son başvuru {applicationDeadline} · Başvurular kapandı</p>}
      {!historical && milestone && <Countdown {...milestone} now={now} />}
      {page.applicationOpen && <div className="form"><Link className="world-cta" href={historical ? "/kayit" : `/etkinlik/${event.slug}/basvuru`}>{historical ? "Başvuru formu" : "Başvur"} ↗</Link></div>}
    </section>
    {historical && <EditionDetails edition={third} />}
    {!historical && !!page.phases.length && <section className="card"><h2>Takvim</h2><ul className="list">{[...page.phases].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).map((phase) =>
      <li key={phase.id}>{phaseNames[phase.kind]}{phase.startsAt <= now && phase.endsAt > now && <> <span className="status-pill" data-state="in_progress">Şimdi</span></>}<small>{time.format(phase.startsAt)} – {time.format(phase.endsAt)}</small></li>)}</ul></section>}
    <div className="event-body" data-background={background ? true : undefined} style={background ? { "--event-background": `url("${background}")` } as CSSProperties : undefined}>
      <div className="grid-cards event-sections">{sectionOrder(page.theme?.layout).map((key) => <Fragment key={key}>{sections[key]}</Fragment>)}</div>
    </div>
  </Shell>;
}
