import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { PageReveal } from "./page-reveal";
import { ThemeToggle } from "./theme-toggle";
import { SiteNav } from "./site-nav";
import { hasSession } from "../modules/identity/access";
import { contrastRatio } from "../theme/tokens";

/** Etkinlik temasının vurgu rengi, navbar zemininde okunuyorsa kullanılır. */
function navAccent(style?: CSSProperties) {
  const accent = (style as Record<string, unknown> | undefined)?.["--accent-dark"];
  return typeof accent === "string" && contrastRatio(accent, "#0c1116") >= 4.5 ? accent : undefined;
}

/**
 * Site kabuğu. Ana sayfa dünyasıyla **aynı temayı** kullanır:
 * aynı palet, aynı tipografi, aynı gezinme ve altbilgi.
 * Menü ve altbilgi, herkese açık sayfalarda da açık oturumu gösterir.
 */
export async function Shell({
  children,
  style,
  signedIn = false,
  wide = false,
}: {
  children: ReactNode;
  style?: CSSProperties;
  /** true → üye alanı (panel, hesap). Oturum durumunu değil, sayfa düzenini belirler. */
  signedIn?: boolean;
  /** true → içerik 88rem yerine daha geniş alanda akar (paneller) */
  wide?: boolean;
}) {
  const session = signedIn || await hasSession();
  return (
    <div
      className={signedIn ? "game-world site member-area" : "game-world site"}
      style={style}
    >
      <a className="skip-link" href="#icerik">
        İçeriğe geç
      </a>
      <SiteNav signedIn={session} workspace={signedIn} accent={navAccent(style)} />

      <main
        id="icerik"
        tabIndex={-1}
        className={`world-page${wide ? " world-page--wide" : ""}`}
      >
        <PageReveal>{children}</PageReveal>
      </main>

      <footer className="world-footer world-width">
        <span>BAÜN GAME JAM</span>
        <Link prefetch={false} href="/gizlilik">Gizlilik</Link>
        <ThemeToggle />
        {session ? <Link prefetch={false} href="/panel">Panele dön ↗</Link> : <Link prefetch={false} href="/giris">Hesabına giriş yap ↗</Link>}
      </footer>
    </div>
  );
}
