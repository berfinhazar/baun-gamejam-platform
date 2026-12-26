"use client";

import { useEffect, useRef, useState } from "react";

export function ApplicationProgress() {
  const host = useRef<HTMLDivElement>(null);
  const [score, setScore] = useState({ ready: 0, total: 0 });
  useEffect(() => {
    const form = host.current?.closest("form");
    if (!form) return;
    const update = () => {
      const fields = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(":required"));
      setScore({ ready: fields.filter(field => field.validity.valid).length, total: fields.length });
    };
    update();
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    return () => {
      form.removeEventListener("input", update);
      form.removeEventListener("change", update);
    };
  }, []);
  const complete = score.total > 0 && score.ready === score.total;
  return <div ref={host} className="quest-meter" data-ready={complete}>
    <span>{complete ? "Göndermeye hazırsın!" : "Zorunlu alanlar"}</span>
    <strong>{score.total ? score.ready + " / " + score.total : "…"}</strong>
    <div aria-hidden="true">{Array.from({length: score.total}, (_, i) =>
      <i key={i} data-lit={i < score.ready} />)}</div>
  </div>;
}
