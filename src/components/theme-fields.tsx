"use client";

import { useState } from "react";
import { contrastRatio, parsePalette, type Palette } from "../theme/tokens";

const labels: Record<keyof Palette, string> = {
  background: "Koyu zemin", surface: "Koyu kart", text: "Koyu temada yazı", accent: "Vurgu", lightBackground: "Açık zemin", lightText: "Açık temada yazı",
};

/** Paleti seçerken önizleme ve kontrast sonucunu gösterir. Kayıtta aynı denetim sunucuda yapılır. */
export function ThemeFields({ initial }: { initial: Palette }) {
  const [palette, setPalette] = useState(initial);
  const valid = parsePalette(palette) !== null;
  const ink = contrastRatio("#000000", palette.accent) >= 4.5 ? "#000000" : "#FFFFFF";
  return <fieldset className="rows-editor">
    <legend>Renk paleti</legend>
    <div className="rows-editor-row">{(Object.keys(labels) as (keyof Palette)[]).map((key) => <div key={key}>
      <label htmlFor={`palette-${key}`}>{labels[key]}</label>
      <input id={`palette-${key}`} type="color" name={`palette.${key}`} value={palette[key]} onChange={(event) => setPalette({ ...palette, [key]: event.target.value })} />
    </div>)}</div>
    <div className="grid-cards">
      <div className="theme-preview" style={{ background: palette.surface, color: palette.text }}>
        <strong style={{ color: palette.accent }}>Koyu önizleme</strong><span>Etkinlik açıklaması böyle görünür.</span>
        <span className="button" style={{ background: palette.accent, color: ink }}>Başvur</span>
      </div>
      <div className="theme-preview" style={{ background: palette.lightBackground, color: palette.lightText }}>
        <strong>Açık önizleme</strong><span>Etkinlik açıklaması böyle görünür.</span>
      </div>
    </div>
    <p role="status" className={valid ? "form-success" : "form-error"}>{valid
      ? `Kontrast yeterli. Yazı ${contrastRatio(palette.text, palette.background).toFixed(1)}:1, vurgu ${contrastRatio(palette.accent, palette.background).toFixed(1)}:1.`
      : "Bu renkler okunur değil. Yazı ve vurgu, zeminle en az 4,5:1 kontrast sağlamalı."}</p>
  </fieldset>;
}
