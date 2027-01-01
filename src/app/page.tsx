import { demoEnabled } from "../modules/identity/demo";

import Link from "next/link";
import { ArchiveGrid } from "../components/archive-grid";
import { ProjectRail } from "../components/project-rail";
import ApplyPage from "./etkinlik/[slug]/basvuru/page";
import { SiteNav } from "../components/site-nav";
import { WorldPortal } from "../components/world-portal";
import { PathTitleFlight } from "../components/path-title";
import { WorldPath } from "../components/world-path";
import { getArchive } from "../modules/events/archive";
import { hasSession } from "../modules/identity/access";
import { getPublicEvent, getPublicShowcase } from "../theme/public-event";
import { themeStyle } from "../theme/theme";
import "./world.css";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [event, signedIn, archive] = await Promise.all([getPublicEvent(), hasSession(), getArchive()]);
  const { applicationOpen, projects } = await getPublicShowcase(event?.id);
  const historical = demoEnabled() && event?.slug === "demo-basvuru";
  const eventUrl = historical ? "/arsiv/2026" : event ? `/etkinlik/${event.slug}` : undefined;
  const actionUrl = applicationOpen ? historical ? "/kayit" : `${eventUrl}/basvuru` : eventUrl ?? "#program";

  return (
    <div
      className="game-world"
      style={themeStyle(event?.palette, event?.font ?? "space-grotesk")}
    >
      <a className="skip-link" href="#icerik">
        İçeriğe geç
      </a>
      <SiteNav overlay signedIn={signedIn} />
      <main id="icerik" tabIndex={-1}>
        <section
          className="world-scroll world-portal"
          data-scroll-scene
          data-portal-scene
          aria-labelledby="world-title"
        >
          <div className="world-scene">
            {/* WebGL portal sahnesi; fallback'te CSS katmanları devrede */}
            <WorldPortal />
            <div className="world-art" aria-hidden="true" />
            <div className="world-grid" aria-hidden="true" />
            <div className="world-blackout" aria-hidden="true" />
            <PathTitleFlight />
            <div className="world-progress" aria-hidden="true" />
            <div className="world-hero world-width">
              <p className="world-kicker">
                <span /> BALIKESİR ÜNİVERSİTESİ{event && !historical ? ` / ${event.year}` : ""}
              </p>
              <h1 id="world-title">
                GAME<br />
                <em>JAM</em><span aria-hidden="true">.</span>
              </h1>
              <p className="world-lead">
                {historical ? "Oyun Geliştirme Kampı" : event?.title ?? "Oyun Geliştirme Kampı ve Game Jam"}
              </p>
              <p className="world-description">
                Oyun geliştirmeyi öğren, ekibini kur ve fikrini oynanabilir bir
                oyuna dönüştür.
              </p>
              <Link href={actionUrl} className="world-cta">
                {applicationOpen ? (historical ? "Başvuru formu" : "Başvur") : event ? "Etkinliği keşfet" : "Kampı keşfet"}{" "}
                <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <div className="world-hud world-width">
              <a href="#program">
                <span aria-hidden="true">↓</span> Keşfetmek için kaydır
              </a>
              {event && <span>{event.location}</span>}
            </div>
          </div>
        </section>

        <section className="world-section world-width world-after-portal" id="program">
          <WorldPath>
            {eventUrl && (
              <Link className="world-text-link" href={eventUrl}>
                Etkinlik programı ↗
              </Link>
            )}
          </WorldPath>
        </section>

        <section className="world-gallery" id="oyunlar">
          <div className="world-width world-section">
            <div className="world-section-head">
              <div>
                <p className="world-kicker">
                  <span /> PROJELER
                </p>
                <h2>Oyun vitrini.</h2>
              </div>
            </div>
            {projects.length > 0 ? (
              <ProjectRail>
                {projects.map((game) => (
                  <li key={game.id} data-project-card="true">
                    <Link
                      href={`/etkinlik/${game.eventSlug}/oyun/${game.slug}`}
                      className="world-project"
                    >
                      <span className="world-project-art" aria-hidden="true" />
                      <div className="world-project-text">
                        <small>{game.eventSlug === "demo-arsiv" && "Platform oyunu · "}{game.genre}</small>
                        <h3>{game.title}</h3>
                        <span aria-hidden="true">↗</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ProjectRail>
            ) : (
              <ProjectRail>
                <li data-project-card="true">
                  <Link href="/arsiv" className="world-project world-project--archive">
                    <span className="world-project-art" aria-hidden="true" />
                    <div className="world-project-text">
                      <small>Henüz yayımlanmış oyun yok</small>
                      <h3>Geçmiş etkinlikleri keşfet</h3>
                      <span aria-hidden="true">↗</span>
                    </div>
                  </Link>
                </li>
              </ProjectRail>
            )}
          </div>
        </section>

        <section className="home-archive" id="arsiv" aria-labelledby="archive-title">
          <div className="home-archive-gate">
            <div className="home-archive-art" aria-hidden="true" />
            <div className="world-width world-section-head">
              <div>
                <p className="world-kicker">
                  <span /> ARŞİV
                </p>
                <h2 id="archive-title">Geçmişin izleri.</h2>
                <p className="world-description">Önceki kamplar, oyunlar ve yarışma sonuçları.</p>
              </div>
              <Link href="/arsiv" className="world-text-link">
                Arşivde ara ↗
              </Link>
            </div>
          </div>
          <div className="world-width home-archive-list">
            <ArchiveGrid history={archive.history} liveArchive={archive.liveArchive.slice(0, 3)} />
          </div>
        </section>

        <section className="site home-apply" id="basvuru" aria-labelledby="apply-title">
          <div className="world-width world-section">
            <div className="world-section-head">
              <div>
                <p className="world-kicker">
                  <span /> BAŞVURU
                </p>
                <h2 id="apply-title">Yola çık.</h2>
              </div>
            </div>
            {event && applicationOpen ? (
              <ApplyPage params={Promise.resolve({ slug: event.slug })} embedded />
            ) : (
              <p className="world-description">
                Şu anda açık başvuru dönemi yok. Önceden davet aldıysan{" "}
                <Link href="/giris" className="world-text-link">hesabına giriş yapabilirsin</Link>.
              </p>
            )}
          </div>
        </section>
      </main>
      <footer className="world-footer world-width">
        <span>BAÜN GAME JAM</span>
        {signedIn ? <Link href="/panel">Panele dön ↗</Link> : <Link href="/giris">Hesabına giriş yap ↗</Link>}
      </footer>
    </div>
  );
}
