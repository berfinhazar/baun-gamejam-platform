import Link from "next/link";
import { ArchiveGrid } from "../../components/archive-grid";
import { SiteNav } from "../../components/site-nav";
import { getArchive } from "../../modules/events/archive";
import { hasSession } from "../../modules/identity/access";
import "../world.css";

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ year?: string; q?: string }> }) {
  const { year: raw, q } = await searchParams;
  const year = typeof raw === "string" && /^\d{4}$/.test(raw) ? Number(raw) : undefined;
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const [{ history, liveArchive, playground, years: filters }, signedIn] =
    await Promise.all([getArchive({ year, search }), hasSession()]);
  return <div className="game-world archive-world">
    <a href="#arsiv-icerigi" className="skip-link">İçeriğe geç</a>
    <SiteNav overlay signedIn={signedIn} />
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
        <form className="archive-filters" action="/arsiv#etkinlikler">
          <label>Etkinlik veya takım<input type="search" name="q" defaultValue={search} maxLength={100} placeholder="GameJam, takım veya tema ara" /></label>
          <label>Yıl<select name="year" defaultValue={year ?? ""}><option value="">Tüm yıllar</option>
            {!filters.includes(year ?? 0) && year && <option value={year}>{year}</option>}
            {filters.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
          <button className="world-cta">Filtrele <span aria-hidden="true">↗</span></button>
          {(search || year) && <Link className="world-text-link" href="/arsiv">Temizle</Link>}
        </form>
        {history.length + liveArchive.length > 0 ? <ArchiveGrid history={history} liveArchive={liveArchive} /> : <div className="archive-no-results">
          <strong>{search || year ? "Bu filtrelere uyan etkinlik yok." : "Henüz arşivlenmiş etkinlik yok."}</strong>
          {search || year
            ? <Link className="world-text-link" href="/arsiv">Tüm etkinlikleri göster</Link>
            : <Link className="world-text-link" href="/#program">Güncel programı incele</Link>}
        </div>}
        {playground && !year && !search && <aside className="edition-playground">
          <p>Platform oyunları</p>
          <Link className="world-text-link" href="/etkinlik/demo-arsiv">Kayıp Sinyal ve Kristal Hafıza ↗</Link>
        </aside>}
      </section>
    </main>
    <footer className="world-footer world-width"><span>BAÜN GAME JAM</span><Link href="/#oyunlar">Oyun vitrini ↗</Link></footer>
  </div>;
}
