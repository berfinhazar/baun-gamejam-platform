import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { EventNav } from "../../../../../components/event-nav";
import { Shell } from "../../../../../components/shell";
import { getActor } from "../../../../../modules/identity/access";
import { eventReport, sections } from "../../../../../modules/operations/statistics";
import { PrintButton } from "./print-button";
import styles from "./report.module.css";

export default async function StatisticsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ bolum?: string; q?: string }>;
}) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  const { bolum, q } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const report = await eventReport(actor, id, bolum, q);
  if (!report) notFound();
  const { event, group, query, rows } = report;
  const base = `/panel/etkinlikler/${id}`;
  const filters = new URLSearchParams({ bolum: group, q: query });

  return <Shell signedIn>
    <article className={styles.report}>
      <header className={styles.heading}>
        <p className="kicker">{event.year} · {event.title}</p>
        <h1>İstatistikler</h1>
        <div className="actions">
          <a className="button button-secondary" href={`/api/rapor/${id}?${filters}&bicim=xlsx`}>Excel indir</a>
          <a className="button button-secondary" href={`/api/rapor/${id}?${filters}&bicim=pdf`}>PDF indir</a>
          <a className="button button-secondary" href={`/api/rapor/${id}?${filters}`}>CSV indir</a>
          <PrintButton />
        </div>
      </header>
      <EventNav id={id} current="/istatistik" />
      <form className={`form ${styles.filters}`} action={`${base}/istatistik`} key={filters.toString()}>
        <label>Rapor bölümü
          <select name="bolum" defaultValue={group}>
            <option value="">Tüm bölümler</option>
            {Object.entries(sections).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <label>Gösterge veya ayrıntı
          <input type="search" name="q" maxLength={100} defaultValue={query} placeholder="Örn. Programcı" />
        </label>
        <button className="button" type="submit">Filtrele</button>
        {(group || query) && <Link className="button button-secondary" href={`${base}/istatistik`}>Temizle</Link>}
      </form>
      {query && <p>Arama sonucu · “{query}”</p>}
      {!rows.length && <p className="card">Seçilen filtreler için kayıt bulunamadı.</p>}
      {Object.entries(sections).map(([key, title]) => {
        const data = rows.filter(row => row.section === key);
        if (!data.length) return null;
        const metric = { applications: "Kategori", years: "Başvuru", education: "Yoklama",
          delivery: "Takım sürümleri", jury: "Değerlendirme" }[key];
        const chart = data.filter(row => row.metric === metric);
        const max = Math.max(1, ...chart.map(row => Number(row.value)));
        return <section className={`card ${styles.block}`} key={key}>
          <h2>{title}</h2>
          {key === "years" && <p className="muted">Yalnızca organizatör olduğun etkinlikler hesaba katılır.</p>}
          {key === "payments" && <p className="muted">Her oturum atamasının en son hakediş sürümü esas alınır.</p>}
          {chart.length > 0 && <figure className={styles.chart}>
            <figcaption>{metric}</figcaption>
            {chart.map((row, index) => <div key={index}>
              <span>{row.label}</span>
              <span className={styles.track} aria-hidden="true"><i style={{ width: `${Number(row.value) / max * 100}%` }} /></span>
              <strong>{row.value}</strong>
            </div>)}
          </figure>}
          <table aria-label={title}>
            <thead><tr><th scope="col">Gösterge</th><th scope="col">Ayrıntı</th><th scope="col">Değer</th></tr></thead>
            <tbody>{data.map((row, index) => <tr key={index}>
              <td>{row.metric}</td><td>{row.label}</td><td>{row.value.replace(".", ",")}</td>
            </tr>)}</tbody>
          </table>
        </section>;
      })}
    </article>
  </Shell>;
}
