import "../../../world.css";

export default function LoadingApplication() {
  return <main className="game-world application-loading"><div className="application-loading-panel" role="status">
    <span className="application-loading-mark" aria-hidden="true" />
    <h1>Başvuru hazırlanıyor</h1>
    <p>Etkinlik bilgileri ve form seçenekleri yükleniyor.</p>
  </div></main>;
}
