"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

const pages = [
  ["", "Ayarlar"], ["/siralama", "Aday sıralaması"], ["/basvurular", "Başvurular"], ["/operasyon", "Organizasyon"], ["/egitim", "Eğitim ve hakediş"], ["/yoklama", "Devam"],
  ["/takimlar", "Takımlar"], ["/teslimler", "Teslimler"], ["/juri", "Jüri"], ["/duyurular", "Duyurular"], ["/kaynaklar", "Kaynaklar"],
  ["/belgeler", "Belgeler"], ["/istatistik", "Raporlar"], ["/denetim", "Denetim"],
] as const;

/** Organizatör ekranları arasındaki ortak gezinme. */
export function EventNav({ id, current }: { id: string; current: (typeof pages)[number][0] }) {
  const list = useRef<HTMLUListElement>(null);
  // Dar ekranda satır yatay kayar; açık sayfanın sekmesi görünür başlar.
  useEffect(() => {
    const active = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (list.current && active) list.current.scrollLeft = active.offsetLeft - list.current.offsetLeft - 24;
  }, [current]);
  return <nav className="event-nav" aria-label="Etkinlik yönetimi">
    <ul ref={list}>{pages.map(([path, label]) => <li key={path}>
      <Link href={`/panel/etkinlikler/${id}${path}`} prefetch={false} aria-current={path === current ? "page" : undefined}>{label}</Link>
    </li>)}</ul>
  </nav>;
}
