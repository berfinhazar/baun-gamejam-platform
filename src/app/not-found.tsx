import Link from "next/link";
import { Shell } from "../components/shell";
import "./world.css";

export default function NotFound() {
  return <Shell><header className="page-mast"><p className="kicker">404</p><h1 className="page-title">Bu yol bir yere çıkmıyor.</h1>
    <p>Sayfa taşınmış olabilir veya hesabının bu kaydı görme yetkisi yoktur.</p></header>
    <Link className="button" href="/">Ana sayfaya dön</Link></Shell>;
}
