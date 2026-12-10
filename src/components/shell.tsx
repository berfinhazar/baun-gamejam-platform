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
  // Gezinme hedefleri sabit; tema değişkenleri CSS'ten gelir, bu yüzden
  // kabuk senkron kalır (istemci bileşenlerinden de kullanılabilsin).
  const eventUrl = "/arsiv";

  return (
    <div
      className="game-world site"
      style={style}
    >
      <a className="skip-link" href="#icerik">
        İçeriğe geç
      </a>
      <header className="world-nav">
        <Link href="/" className="world-brand">
          <span className="world-mark" aria-hidden="true" />
          BAÜN<span>GAME JAM</span>
        </Link>
        <nav aria-label="Ana gezinme">
          <Link href="/arsiv">Arşiv</Link>
          <Link href="/kayit">Başvuru</Link>
          <Link href="/baglanti">Bağlantı</Link>
        </nav>
        {signedIn ? (
          <Link href="/panel" className="world-login">
            Panel <span aria-hidden="true">↗</span>
          </Link>
        ) : (
          <Link href="/giris" className="world-login">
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
        <Link href="/giris">Hesabına giriş yap ↗</Link>
      </footer>
    </div>
  );
}
