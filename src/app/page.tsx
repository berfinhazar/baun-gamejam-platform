import Link from "next/link";
import { Shell } from "../components/shell";
import { getPublicEvent } from "../theme/public-event";
import { themeStyle } from "../theme/theme";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const event = await getPublicEvent();

  return (
    <Shell style={themeStyle(event?.palette, event?.font ?? "space-grotesk")}>
      <section className="hero" aria-labelledby="etkinlik">
        <div>
          {event && <p className="event-meta">{event.year} · {event.location}</p>}
          <h1 id="etkinlik">{event?.title ?? "Oyun Geliştirme Kampı ve Game Jam"}</h1>
          <p>{event?.description ?? "Balıkesir Üniversitesi oyun geliştirme kampı ve yarışma platformu."}</p>
          <Link className="button" href={event ? `/etkinlik/${event.slug}` : "/giris"}>{event ? "Etkinliği aç" : "Hesabına giriş yap"} ↗</Link>
        </div>
        <div className="hero-art" aria-hidden="true"><span /></div>
      </section>
    </Shell>
  );
}
