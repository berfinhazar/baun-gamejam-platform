import type { CSSProperties } from "react";
import { contrastRatio, parsePalette } from "./tokens";

const fonts: Readonly<Record<string, string>> = {
  "space-grotesk": '"Space Grotesk", "Trebuchet MS", system-ui, sans-serif',
  inter: 'Inter, system-ui, sans-serif',
};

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
  } as CSSProperties;
}
