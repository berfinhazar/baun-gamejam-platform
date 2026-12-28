import Link from "next/link";
import { actionName, type auditTrail } from "../modules/operations/audit";

export function AuditList({ trail, base, query, page, showEvent = false }: {
  trail: Awaited<ReturnType<typeof auditTrail>>; base: string; query: string; page: number; showEvent?: boolean;
}) {
  const link = (target: number) => `${base}?${new URLSearchParams({ q: query, sayfa: String(target) })}`;
  return <section className="card"><h2>İşlem kayıtları</h2>
    <form className="form" action={base}><label>İşlem, kişi veya gerekçe ara<input type="search" name="q" defaultValue={query} maxLength={80} /></label><button className="button button-secondary">Ara</button></form>
    {!trail.rows.length ? <p className="muted">Kayıt bulunamadı.</p> : <table aria-label="İşlem kayıtları"><thead><tr><th scope="col">Zaman</th><th scope="col">Kişi</th><th scope="col">İşlem</th>{showEvent && <th scope="col">Etkinlik</th>}<th scope="col">Ayrıntı</th></tr></thead>
      <tbody>{trail.rows.map((row) => <tr key={row.id}><td><time dateTime={row.at.toISOString()}>{row.at.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "medium" })}</time></td>
        <td>{row.actor}</td><td>{actionName(row.action)}</td>{showEvent && <td>{row.event ?? "—"}</td>}<td>{row.reason ?? "—"}</td></tr>)}</tbody></table>}
    <nav className="actions" aria-label="Kayıt sayfaları">{page > 1 && <Link className="button button-secondary" href={link(page - 1)}>Daha yeni</Link>}{trail.more && <Link className="button button-secondary" href={link(page + 1)}>Daha eski</Link>}</nav>
  </section>;
}
