"use client";

import { useId, useState } from "react";

type Criterion = { label: string; weight: number; min: number; max: number };

export function SelectionRuleFields({ initial }: { initial: Criterion[] }) {
  const prefix = useId();
  const [items, setItems] = useState(initial.length ? initial : [{ label: "", weight: 100, min: 0, max: 10 }]);
  const total = items.reduce((result, item) => result + item.weight, 0);

  function update(index: number, changes: Partial<Criterion>) {
    setItems((previous) => previous.map((item, position) => position === index ? { ...item, ...changes } : item));
  }

  return <fieldset className="selection-criteria">
    <legend>Değerlendirme ölçütleri</legend>
    <p id={`${prefix}-total`} className="action-feedback" aria-live="polite">Ağırlık toplamı · %{total} / 100</p>
    <input type="hidden" name="criteria" value={JSON.stringify(items)} />
    {items.map((item, index) => <div className="selection-criterion" key={index}>
      <label>Ölçüt adı<input value={item.label} onChange={(event) => update(index, { label: event.target.value })} required maxLength={100} /></label>
      <label>Ağırlık (%)<input type="number" min={1} max={100} required value={item.weight} onChange={(event) => update(index, { weight: Number(event.target.value) })} /></label>
      <label>En düşük<input type="number" min={0} max={999} required value={item.min} onChange={(event) => update(index, { min: Number(event.target.value) })} /></label>
      <label>En yüksek<input type="number" min={item.min + 1} max={1000} required value={item.max} onChange={(event) => update(index, { max: Number(event.target.value) })} /></label>
      {items.length > 1 && <button type="button" className="button button-secondary" onClick={() =>
        setItems((old) => old.filter((_, position) => position !== index))}>Ölçütü kaldır</button>}
    </div>)}
    {items.length < 12 && <button type="button" className="button button-secondary" onClick={() =>
      setItems((old) => [...old, { label: "", weight: 1, min: 0, max: 10 }])}>Ölçüt ekle</button>}
  </fieldset>;
}
