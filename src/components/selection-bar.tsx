"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Group = { id: string; label: string; free: number };
const formId = "secim-formu";

/** Reloads the server-rendered list while scoring runs in the background. */
export function ScoringRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

/** The checkboxes live in the list and join this form through their form attribute. */
export function SelectionBar({ action, eventId, groups }: {
  action: (state: string, data: FormData) => Promise<string>; eventId: string; groups: Group[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const [message, dispatch, pending] = useActionState(action, "");
  const [chosen, setChosen] = useState<{ group: string; ready: boolean }[]>([]);
  const [decision, setDecision] = useState("accepted");
  const boxes = () => Array.from(form.current?.elements ?? []).filter((item): item is HTMLInputElement =>
    item instanceof HTMLInputElement && item.name === "aday");
  const count = () => setChosen(boxes().filter(box => box.checked).map(box => ({ group: box.dataset.group ?? "", ready: box.dataset.ready === "true" })));

  useEffect(() => {
    const change = (event: Event) => { if (event.target instanceof HTMLInputElement && event.target.name === "aday") count(); };
    document.addEventListener("change", change);
    count();
    return () => document.removeEventListener("change", change);
  }, [message]);

  function pickTop() {
    const left = new Map(groups.map(group => [group.id, group.free]));
    for (const box of boxes()) {
      const free = left.get(box.dataset.group ?? "") ?? 0;
      box.checked = box.dataset.ranked === "true" && free > 0;
      if (box.checked) left.set(box.dataset.group ?? "", free - 1);
    }
    count();
  }
  const accepting = decision === "accepted";
  const over = accepting ? groups.filter(group => chosen.filter(row => row.group === group.id).length > group.free) : [];
  const unverified = accepting ? chosen.filter(row => !row.ready).length : 0;

  return <form id={formId} ref={form} className="form pick-bar" aria-label="Seçilen adaylar için karar" aria-busy={pending} onSubmit={event => {
    event.preventDefault();
    const question = accepting ? `${chosen.length} aday kabul edilsin ve kabul e-postası gönderilsin mi? Bu işlem geri alınamaz.`
      : `${chosen.length} aday için karar kaydedilsin ve sonuç e-postası gönderilsin mi?`;
    if (!window.confirm(question)) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  }}>
    <input type="hidden" name="eventId" value={eventId} />
    <div className="pick-count">
      <strong aria-live="polite">{chosen.length} aday seçili</strong>
      <span>{groups.map(group => `${group.label} ${chosen.filter(row => row.group === group.id).length} / ${group.free} boş yer`).join(" · ")}</span>
      <button type="button" className="button button-secondary" onClick={pickTop}>Boş yer kadar ilk adayı işaretle</button>
    </div>
    <label>Karar<select name="decision" value={decision} onChange={event => setDecision(event.target.value)}>
      <option value="accepted">Kabul et ve e-posta gönder</option>
      <option value="waitlisted">Yedeğe al</option>
      <option value="rejected">Reddet</option>
    </select></label>
    <label>Gerekçe<input name="reason" minLength={3} maxLength={1500} required placeholder="Kararın gerekçesini yaz" /></label>
    <button className="button" disabled={pending || !chosen.length || over.length > 0 || unverified > 0}>
      {pending ? "Kaydediliyor…" : accepting ? "Onayla ve e-posta gönder" : "Kararı kaydet"}</button>
    {(over.length > 0 || unverified > 0) && <p className="pick-warning" role="status">
      {over.map(group => `${group.label} kontenjanı aşılıyor. `)}
      {unverified > 0 && `Seçilen ${unverified} adayın öğrenci belgesi doğrulanmadı.`}
    </p>}
    {!pending && message && <p className="action-feedback" role="status">{message}</p>}
  </form>;
}
