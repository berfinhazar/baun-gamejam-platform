import "./application.css";

export default function LoadingApplication() {
  return <main className="apply-loading"><div className="apply-loading-body" role="status">
    <h1>Başvuru formu açılıyor</h1>
    <div className="apply-loading-track" aria-hidden="true" />
  </div></main>;
}
