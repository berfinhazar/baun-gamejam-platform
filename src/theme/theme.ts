import type { CSSProperties } from "react";
import { contrastRatio, parsePalette } from "./tokens";

const fonts: Readonly<Record<string, string>> = {
  "space-grotesk": '"Space Grotesk", "Trebuchet MS", system-ui, sans-serif',
  inter: 'Inter, system-ui, sans-serif',
};

/** Vurgu rengini açık zeminde okunana kadar koyulaştırır. */
function readable(accent: string, ...backgrounds: string[]) {
  let channels = [1, 3, 5].map((offset) => Number.parseInt(accent.slice(offset, offset + 2), 16));
  const hex = () => `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  while (channels.some(Boolean) && backgrounds.some((background) => contrastRatio(hex(), background) < 4.8)) {
    channels = channels.map((channel) => Math.floor(channel * 0.92));
  }
  return hex();
}

export function themeStyle(paletteInput: unknown, fontKey: string): CSSProperties {
  const palette = parsePalette(paletteInput);
  const heading = Object.hasOwn(fonts, fontKey) ? fonts[fontKey] : fonts.inter;
  if (!palette) return { "--heading-font": heading } as CSSProperties;

  const ink = contrastRatio("#000000", palette.accent) >= 4.5 ? "#000000" : "#FFFFFF";

  return {
    "--heading-font": heading,
    "--surface-dark": palette.surface,
    "--background-dark": palette.background,
    "--text-dark": palette.text,
    "--accent-dark": palette.accent,
    "--accent-ink-dark": ink,
    "--background-light": palette.lightBackground,
    "--text-light": palette.lightText,
    "--accent-light": readable(palette.accent, palette.lightBackground, "#FFFFFF"),
  } as CSSProperties;
}
