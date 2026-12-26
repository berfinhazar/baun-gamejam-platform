import "./application.css";

export default function LoadingApplication() {
  return <main className="apply-loading"><div className="apply-loading-body" role="status">
    <div className="warp-gate" aria-hidden="true" />
    <h1>Portal açılıyor…</h1>
    <p>Başvuru formunu hazırlıyoruz.</p>
    <div className="apply-loading-track" aria-hidden="true" />
  </div></main>;
}
