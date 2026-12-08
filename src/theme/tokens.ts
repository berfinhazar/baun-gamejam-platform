import { z } from "zod";

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const paletteSchema = z.object({
  background: color,
  surface: color,
  text: color,
  accent: color,
  lightBackground: color,
  lightText: color,
});

export type Palette = z.infer<typeof paletteSchema>;

function luminance(hex: string): number {
  const linear = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function parsePalette(input: unknown): Palette | null {
  const result = paletteSchema.safeParse(input);
  if (!result.success) return null;
  const palette = result.data;
  const valid = [
    [palette.text, palette.background],
    [palette.text, palette.surface],
    [palette.lightText, palette.lightBackground],
    [palette.lightText, "#FFFFFF"],
    ["#095B43", palette.lightBackground],
    [palette.accent, palette.background],
    [palette.accent, palette.surface],
  ].every(([foreground, background]) => contrastRatio(foreground, background) >= 4.5);

  return valid ? palette : null;
}
