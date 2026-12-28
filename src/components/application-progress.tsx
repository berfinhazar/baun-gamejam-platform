"use client";

import { useEffect, useRef, useState } from "react";

export function ApplicationProgress() {
  const host = useRef<HTMLDivElement>(null);
  const [score, setScore] = useState({ ready: 0, total: 0 });
  useEffect(() => {
    const form = host.current?.closest("form");
    if (!form) return;
    const update = () => {
      const fields = Array.from(form.elements).filter((field): field is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
        field.matches(":required"));
      setScore({ ready: fields.filter(field => field.validity.valid).length, total: fields.length });
    };
    update();
    // The code field belongs to this form but sits in the first step, outside its markup.
    document.addEventListener("input", update);
    document.addEventListener("change", update);
    return () => {
      document.removeEventListener("input", update);
      document.removeEventListener("change", update);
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
