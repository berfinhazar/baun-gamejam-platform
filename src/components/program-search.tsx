"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

type Program = { id: string; faculty: string; program: string };

function normalize(text: string) {
  return text.toLocaleLowerCase("tr").replaceAll("ı", "i").normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function keywords(text: string) {
  const words = normalize(text);
  const initials = words.split(" ").filter(w => w !== "ve").map(w => w[0]).join("");
  return words + " " + initials + (words.includes("meslek yuksekokulu") ? " myo" : "");
}

export function ProgramSearch({ programs }: { programs: Program[] }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, select] = useState<Program | null>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const items = useMemo(() => programs.map(row => ({
    ...row, text: keywords(row.program) + " " + keywords(row.faculty),
  })).sort((a,b) => a.program.localeCompare(b.program, "tr") || a.faculty.localeCompare(b.faculty, "tr")), [programs]);
  const terms = normalize(selected ? "" : query).split(" ");
  const results = items.filter(item => terms.every(term => item.text.includes(term)));
  const current = results[index];
  const active = open && current ? id + "-" + current.id : undefined;
  useEffect(() => {
    if (active) document.getElementById(active)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    field.setCustomValidity(query && !selected ? "Listeden bir bölüm seç." : "");
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }, [query, selected]);
  function choose(item: Program) {
    select(item);
    setQuery(item.program);
    setOpen(false);
  }
  function show() {
    setIndex(selected ? Math.max(0, items.findIndex(row => row.id === selected.id)) : 0);
    setOpen(true);
  }
  return <div className="apply-full program-search">
    <label htmlFor={id}>Fakülte ve bölüm</label>
    <input type="hidden" name="departmentId" value={selected?.id ?? ""} />
    <input id={id} ref={input} type="search" required autoComplete="off" spellCheck={false}
      role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={id + "-list"}
      aria-activedescendant={active} aria-describedby={id + "-status"} value={query}
      placeholder="Fakülte, yüksekokul veya bölüm ara"
      onFocus={e => { if (selected) e.target.select(); show(); }}
      onClick={() => { if (!open) show(); }}
      onBlur={() => setOpen(false)}
      onChange={e => { select(null); setQuery(e.target.value); setIndex(0); setOpen(true); }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); }
        if (e.key === "Enter" && open) { e.preventDefault(); if (current) choose(current); }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!open) show();
          else if (results.length) setIndex((index + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
        }
      }} />
    <small id={id + "-status"} role="status">{open
      ? results.length ? results.length + " sonuç · Listeden bölümünü seç" : "Sonuç bulunamadı. Daha kısa bir kelime dene."
      : selected ? selected.faculty : "Bölümünü seçince bağlı olduğu okul da kaydedilir."}</small>
    <ul id={id + "-list"} role="listbox" aria-label="BAÜN programları" hidden={!open || !results.length}>
      {open && results.map((item, i) => <li key={item.id} role="option" id={id + "-" + item.id}
        data-active={index === i} aria-selected={selected?.id === item.id}
        onMouseDown={e => e.preventDefault()} onClick={() => choose(item)}>
        <strong>{item.program}</strong><span>{item.faculty}</span>
      </li>)}
    </ul>
  </div>;
}
