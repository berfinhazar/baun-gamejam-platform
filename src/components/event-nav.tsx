import Link from "next/link";

const pages = [
  ["", "Ayarlar"], ["/basvurular", "Başvurular"], ["/operasyon", "Organizasyon"], ["/egitim", "Eğitim ve hakediş"], ["/yoklama", "Devam"],
  ["/takimlar", "Takımlar"], ["/teslimler", "Teslimler"], ["/juri", "Jüri"], ["/duyurular", "Duyurular"], ["/kaynaklar", "Kaynaklar"],
  ["/belgeler", "Belgeler"], ["/istatistik", "Raporlar"], ["/denetim", "Denetim"],
] as const;

/** Organizatör ekranları arasındaki ortak gezinme. */
export function EventNav({ id, current }: { id: string; current: (typeof pages)[number][0] }) {
  return <nav className="event-nav" aria-label="Etkinlik yönetimi">
    <ul>{pages.map(([path, label]) => <li key={path}>
      <Link href={`/panel/etkinlikler/${id}${path}`} prefetch={false} aria-current={path === current ? "page" : undefined}>{label}</Link>
    </li>)}</ul>
  </nav>;
}
