"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/** Büyük dosyalar için gerçek yükleme ilerlemesi gösteren form. */
export function UploadForm({ endpoint, label, children }: { endpoint: string; label: string; children: ReactNode }) {
  const router = useRouter();
  const request = useRef<XMLHttpRequest | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ message: string; error: boolean } | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const form = event.currentTarget;
    const xhr = new XMLHttpRequest();
    request.current = xhr;
    setProgress(0);
    setResult(null);
    const finish = (message: string, error: boolean) => {
      request.current = null;
      setProgress(null);
      setResult({ message, error });
    };
    xhr.upload.onprogress = ({ lengthComputable, loaded, total }) => { if (lengthComputable) setProgress(Math.round(loaded / total * 100)); };
    xhr.onerror = () => finish("Bağlantı kesildi. Dosya kaydedilmedi, yeniden dene.", true);
    xhr.onabort = () => finish("Yükleme iptal edildi.", true);
    xhr.onload = () => {
      let message = "İşlem tamamlanamadı.";
      try { message = JSON.parse(xhr.responseText).message ?? message; } catch { /* Yanıt JSON değilse genel ileti kalır. */ }
      const ok = xhr.status >= 200 && xhr.status < 300;
      finish(message, !ok);
      if (ok) { form.reset(); router.refresh(); }
    };
    xhr.open("POST", endpoint);
    xhr.send(new FormData(form));
  }

  const busy = progress !== null;
  return <form className="form" method="post" onSubmit={submit} aria-busy={busy}>
    {children}
    <div className="actions">
      <button className="button" disabled={busy}>{busy ? "Gönderiliyor…" : label}</button>
      {busy && progress < 100 && <button className="button button-secondary" type="button" onClick={() => request.current?.abort()}>İptal et</button>}
    </div>
    {busy && <div className="upload-progress">
      <progress max={100} value={progress} aria-label="Yükleme ilerlemesi" />
      <span role="status">{progress < 100 ? `%${progress} yüklendi` : "Dosyalar denetleniyor…"}</span>
    </div>}
    {result && <p className={result.error ? "form-error" : "form-success"} role={result.error ? "alert" : "status"}>{result.message}</p>}
  </form>;
}
