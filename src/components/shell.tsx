import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

export function Shell({ children, style, signedIn = false }: {
  children: ReactNode;
  style?: CSSProperties;
  signedIn?: boolean;
}) {
  return (
    <div className="site" style={style}>
      <a href="#icerik" className="skip-link">İçeriğe geç</a>
      <header className="site-header">
        <Link href="/" className="brand"><span aria-hidden="true" className="brand-icon">↗</span> BAÜN Game Jam</Link>
        <nav aria-label="Ana gezinme">
          <Link className="mr-4" href="/arsiv">Arşiv</Link>
          {signedIn ? <Link href="/panel">Panel</Link> : <><Link className="mr-4" href="/kayit">Başvuru</Link><Link href="/giris">Giriş yap</Link></>}
        </nav>
      </header>
      <main className="shell" id="icerik" tabIndex={-1}>{children}</main>
    </div>
  );
}
