"use client";

/**
 * Site gezinmesi · "yol".
 *
 * - Alt kenar, sahnedeki taş bloklar gibi basamaklıdır. Kaydırdıkça bu kenarda
 *   bir ışık ilerler; ana sayfada her bölümde o bölümün bağlantısının altına gelir.
 * - Bölüm değişince vurgu rengi ve (açıksa) kaydırma seslerinin sazı değişir.
 * - Dar ekranda sağ alttaki düğme, bulunduğu noktadan tam ekran haritaya büyür. Yerel <dialog> odak
 *   tuzağını, Esc ile kapanmayı ve odağın düğmeye dönmesini sağlar.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ambienceEnabled, resetScroll, setRegion, setScroll, subscribeAmbience, toggleAmbience, type Region } from "./ambience";
import { trailDepth, trailHeight, trailLine, trailPosition, type TrailStop } from "./trail";
import "./site-nav.css";

/** Bölümün sesinin adı */
const sounds: Record<Region, string> = {
  portal: "Gizemli geçit",
  camp: "Kamp ateşi",
  crystal: "Kristal mağara",
  ruins: "Eski harabe",
};

type Item = { href: string; label: string; note: string; section?: string; region: Region };

const publicItems: Item[] = [
  { href: "/#program", label: "Program", note: "Eğitim, ekip ve yarışma", section: "program", region: "camp" },
  { href: "/#oyunlar", label: "Oyunlar", note: "Yayımlanan oyunlar", section: "oyunlar", region: "crystal" },
  { href: "/arsiv", label: "Arşiv", note: "Geçmiş etkinlikler ve sonuçlar", section: "arsiv", region: "ruins" },
  { href: "/kayit", label: "Başvuru", note: "Kampa katılmak için", section: "basvuru", region: "camp" },
];
const memberItems: Item[] = [
  { href: "/arsiv", label: "Arşiv", note: "Geçmiş etkinlikler ve sonuçlar", region: "ruins" },
  { href: "/kayit", label: "Başvuru", note: "Kampa katılmak için", region: "camp" },
  { href: "/hesap", label: "Hesabım", note: "Parola ve oturumlar", region: "portal" },
];

function pageRegion(path: string): Region {
  if (path.startsWith("/arsiv")) return "ruins";
  if (path.includes("/oyun/")) return "crystal";
  if (path === "/") return "portal";
  return "camp";
}

const line = trailLine();

export function SiteNav({ signedIn = false, workspace = false, overlay = false, accent }: {
  /** true → oturum açık: "Giriş yap" yerine Panel bağlantısı görünür */
  signedIn?: boolean;
  /** true → panel ya da hesap sayfası: ses düğmesi görünmez */
  workspace?: boolean;
  /** true → sayfanın ilk sahnesi navbarın altından başlar */
  overlay?: boolean;
  /** Etkinliğin kendi vurgu rengi; verilirse bölüm renginin yerine geçer */
  accent?: string;
}) {
  const path = usePathname();
  const home = path === "/";
  // Ana sayfada menü, oturum açıkken de sayfanın bölümlerini gösterir.
  const items = signedIn && !home ? memberItems : publicItems;
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [section, setSection] = useState<string>();
  const [open, setOpen] = useState(false);
  const sound = useSyncExternalStore(subscribeAmbience, ambienceEnabled, () => false);
  const region = (home && items.find((item) => item.section && item.section === section)?.region) || pageRegion(path);

  // Panel çalışma alanıdır: orada ses çalmaz.
  useEffect(() => setRegion(workspace ? null : region), [region, workspace]);

  useEffect(() => {
    const bar = header.current;
    if (!bar) return;
    const sections = home
      ? publicItems.flatMap(({ section: id }) => {
        const target = id && document.getElementById(id);
        return target ? [{ id, target, link: bar.querySelector<HTMLElement>(`.trail-links [data-section="${id}"]`) }] : [];
      })
      : [];
    // Sayfa içi bağlantı bölümü bu boşlukla durdurur; ışık da aynı noktada varır
    const landing = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const width = bar.clientWidth;
      const scroll = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const stops: TrailStop[] = [];
      let current: string | undefined;
      for (const { id, target, link } of sections) {
        const top = target.getBoundingClientRect().top;
        if (scroll >= Math.min(max, top + scroll - window.innerHeight * 0.45)) current = id;
        const box = link?.getBoundingClientRect();
        if (box?.width) stops.push({ scroll: Math.min(top + scroll - landing, max - 80), x: (box.left + box.width / 2) / width });
      }
      const x = trailPosition(scroll, max, stops);
      bar.style.setProperty("--trail-x", `${(x * width).toFixed(1)}px`);
      bar.style.setProperty("--trail-y", `${trailDepth(x)}px`);
      bar.toggleAttribute("data-scrolled", scroll > 24);
      setSection(current);
      setScroll(scroll);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const size = new ResizeObserver(schedule);
    size.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    resetScroll();
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [home, path]);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 861px)");
    const close = () => { if (wide.matches) menu.current?.close(); };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  const current = (item: Item) => {
    if (home) return item.section && item.section === section ? "location" as const : undefined;
    if (item.section === "basvuru" && path.endsWith("/basvuru")) return "page" as const;
    return path === item.href || path.startsWith(`${item.href}/`) ? "page" as const : undefined;
  };
  const links = (withNotes: boolean) => items.map((item) => (
    <li key={item.label} data-region={item.region}>
      <Link
        prefetch={false}
        href={home && item.section ? `/#${item.section}` : item.href}
        data-section={item.section}
        aria-current={current(item)}
        onClick={() => menu.current?.close()}
      >
        <span className="trail-label">{item.label}</span>
        {withNotes && <span className="trail-note">{item.note}</span>}
      </Link>
    </li>
  ));
  const entry = signedIn ? { href: "/panel", label: "Panel" } : { href: "/giris", label: "Giriş yap" };

  return (
    <header
      ref={header}
      className="trail-nav"
      data-region={region}
      data-overlay={overlay || undefined}
      data-accent={accent ? "" : undefined}
      style={accent ? { "--event-accent": accent } as CSSProperties : undefined}
    >
      <div className="trail-bar">
        <Link prefetch={false} href="/" className="trail-brand">
          <span className="trail-mark" aria-hidden="true" />
          BAÜN<span className="trail-brand-sub">GAME JAM</span>
        </Link>
        <nav className="trail-links" aria-label="Ana gezinme"><ul>{links(false)}</ul></nav>
        <div className="trail-tools">
          {!workspace && (
            <button type="button" className="trail-sound" aria-pressed={sound} onClick={toggleAmbience}
              title={sound ? "Kaydırma sesini kapat" : "Kaydırma sesini aç"}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
                {sound ? <path className="trail-sound-wave" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
                  : <path d="m16 9.5 5 5m0-5-5 5" />}
              </svg>
              <span className="trail-sound-label">Ses</span>
              {sound && <span className="trail-sound-name" aria-hidden="true">{sounds[region]}</span>}
            </button>
          )}
          <Link prefetch={false} href={entry.href} className="trail-entry">
            {entry.label} <span aria-hidden="true">↗</span>
          </Link>
          <button type="button" className="trail-toggle" aria-haspopup="dialog" aria-expanded={open}
            onClick={() => { menu.current?.showModal(); setOpen(true); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h7v4h5v4h6M3 17h5" /></svg>
            Menü
          </button>
        </div>
      </div>

      <div className="trail-edge" aria-hidden="true">
        <svg viewBox={`0 0 1000 ${trailHeight}`} preserveAspectRatio="none">
          <path className="trail-ground" d={`${line}V0H0Z`} />
          <path className="trail-line" d={line} />
        </svg>
        <svg className="trail-lit" viewBox={`0 0 1000 ${trailHeight}`} preserveAspectRatio="none">
          <path className="trail-line" d={line} />
        </svg>
        <span className="trail-light"><i /></span>
      </div>

      <dialog ref={menu} className="trail-menu" aria-label="Menü" data-lenis-prevent onClose={() => setOpen(false)}>
        <div className="trail-menu-head">
          <Link prefetch={false} href="/" className="trail-brand" onClick={() => menu.current?.close()}>
            <span className="trail-mark" aria-hidden="true" />
            BAÜN<span className="trail-brand-sub">GAME JAM</span>
          </Link>
        </div>
        <nav aria-label="Mobil gezinme"><ul className="trail-map">{links(true)}</ul></nav>
        <div className="trail-menu-foot">
          <Link prefetch={false} href={entry.href} className="trail-menu-entry" onClick={() => menu.current?.close()}>
            {entry.label} <span aria-hidden="true">↗</span>
          </Link>
          <button type="button" className="trail-close" onClick={() => menu.current?.close()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            Kapat
          </button>
        </div>
      </dialog>
    </header>
  );
}
