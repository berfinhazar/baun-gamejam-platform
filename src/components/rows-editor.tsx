"use client";

import { useId, useState } from "react";

type Value = string | number | boolean;
export type Column = {
  key: string; label: string; type?: "text" | "number" | "checkbox" | "select" | "textarea" | "datetime-local";
  options?: { value: string; label: string }[]; min?: number; max?: number; pattern?: string; title?: string; required?: boolean;
};

/** Yapılandırma satırlarını alan alan düzenler, forma JSON olarak ekler. Doğrulama sunucudadır. */
export function RowsEditor({ name, legend, columns, initial, blank, addLabel, minimum = 0, sumKey }: {
  name: string; legend: string; columns: Column[]; initial: Record<string, Value>[]; blank: Record<string, Value>;
  addLabel: string; minimum?: number;
  /** Toplamı 100 olması gereken sütun */
  sumKey?: string;
}) {
  const id = useId();
  const [next, setNext] = useState(initial.length);
  const [rows, setRows] = useState(() => initial.map((row, index) => ({ key: index, row })));
  const change = (key: number, column: Column, raw: string | boolean) => setRows((current) => current.map((entry) => entry.key !== key ? entry
    : { ...entry, row: { ...entry.row, [column.key]: column.type === "number" ? (raw === "" ? "" : Number(raw)) : raw } }));
  const total = sumKey ? rows.reduce((sum, { row }) => sum + (Number(row[sumKey]) || 0), 0) : 100;

  return <fieldset className="rows-editor">
    <legend>{legend}</legend>
    <input type="hidden" name={name} value={JSON.stringify(rows.map(({ row }) => row))} />
    {!rows.length && <p className="muted">Henüz satır yok.</p>}
    {rows.map(({ key, row }, index) => <div className="rows-editor-row" key={key} role="group" aria-label={`${legend} ${index + 1}`}>
      {columns.map((column) => {
        const field = `${id}-${key}-${column.key}`;
        const value = row[column.key];
        return <div key={column.key} className={column.type === "checkbox" ? "rows-editor-check" : undefined}>
          <label htmlFor={field}>{column.label}</label>
          {column.type === "select" ? <select id={field} value={String(value)} onChange={(event) => change(key, column, event.target.value)}>
            {column.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select> : column.type === "textarea" ? <textarea id={field} value={String(value ?? "")} rows={3} required={column.required !== false}
            onChange={(event) => change(key, column, event.target.value)} /> : column.type === "checkbox" ? <input id={field} type="checkbox" checked={Boolean(value)} onChange={(event) => change(key, column, event.target.checked)} />
            : <input id={field} type={column.type ?? "text"} value={String(value ?? "")} min={column.min} max={column.max} pattern={column.pattern}
              title={column.title} required={column.required !== false} onChange={(event) => change(key, column, event.target.value)} />}
        </div>;
      })}
      {rows.length > minimum && <button type="button" className="button button-secondary" aria-label={`${legend} ${index + 1} satırını sil`}
        onClick={() => setRows((current) => current.filter((entry) => entry.key !== key))}>Sil</button>}
    </div>)}
    <button type="button" className="button button-secondary" onClick={() => { setRows((current) => [...current, { key: next, row: { ...blank } }]); setNext(next + 1); }}>{addLabel}</button>
    {sumKey && <p role="status" className={total === 100 ? "form-success" : "form-error"}>Ağırlık toplamı {total} / 100</p>}
  </fieldset>;
}
