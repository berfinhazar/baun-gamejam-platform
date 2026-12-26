import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { PageReveal } from "./page-reveal";

/**
 * Site kabuğu. Ana sayfa dünyasıyla **aynı temayı** kullanır:
 * aynı palet, aynı tipografi, aynı gezinme ve altbilgi.
 */
export function Shell({
  children,
  style,
  signedIn = false,
  wide = false,
}: {
  children: ReactNode;
  style?: CSSProperties;
  signedIn?: boolean;
  /** true → içerik 88rem yerine daha geniş alanda akar (paneller) */
  wide?: boolean;
}) {
  return (
    <div
      className={signedIn ? "game-world site member-area" : "game-world site"}
      style={style}
    >
      <a className="skip-link" href="#icerik">
        İçeriğe geç
      </a>
      <header className="world-nav">
        <Link prefetch={false} href="/" className="world-brand">
          <span className="world-mark" aria-hidden="true" />
          BAÜN<span>GAME JAM</span>
        </Link>
        <nav aria-label="Ana gezinme">
          <Link prefetch={false} href="/arsiv">Arşiv</Link>
          <Link prefetch={false} href="/kayit">Başvuru</Link>
          {signedIn ? <Link prefetch={false} href="/hesap">Hesabım</Link> : <Link prefetch={false} href="/#program">Program</Link>}
        </nav>
        {signedIn ? (
          <Link prefetch={false} href="/panel" className="world-login">
            Panel <span aria-hidden="true">↗</span>
          </Link>
        ) : (
          <Link prefetch={false} href="/giris" className="world-login">
            Giriş yap <span aria-hidden="true">↗</span>
          </Link>
        )}
      </header>

      <main
        id="icerik"
        tabIndex={-1}
        className={`world-page${wide ? " world-page--wide" : ""}`}
      >
        <PageReveal>{children}</PageReveal>
      </main>

      <footer className="world-footer world-width">
        <span>BAÜN GAME JAM</span>
        {signedIn ? <Link prefetch={false} href="/panel">Panele dön ↗</Link> : <Link prefetch={false} href="/giris">Hesabına giriş yap ↗</Link>}
      </footer>
    </div>
  );
}
