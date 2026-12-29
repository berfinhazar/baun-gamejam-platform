"use client";

import Link from "next/link";
import "./world.css";

/** Ayrıntı yalnızca sunucu günlüğüne yazılır. Ziyaretçi olay numarasını görür. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="game-world site"><main id="icerik" className="world-page" role="alert"><header className="page-mast">
    <h1 className="page-title">Sayfa açılamadı.</h1>
    <p>Beklenmeyen bir hata oluştu. Tekrar dene. Sorun sürerse organizatöre bildir.</p>
    {error.digest && <p className="muted">Olay numarası: {error.digest}</p>}</header>
    <button className="button" type="button" onClick={reset}>Tekrar dene</button>{" "}
    <Link className="button button-secondary" href="/">Ana sayfa</Link></main></div>;
}
