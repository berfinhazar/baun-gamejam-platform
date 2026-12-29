import { z } from "zod";

/** "1250,50" gibi tutarları kuruşa çevirir. Kayan noktalı sayı kullanılmaz. */
export const money = z.string().trim().regex(/^\d{1,13}(?:[.,]\d{1,2})?$/, "Tutarı 1250,50 biçiminde gir.").transform((value) => {
  const [whole, fraction = ""] = value.split(/[.,]/);
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
});

export function plainMoney(minor: bigint) {
  const absolute = minor < 0n ? -minor : minor;
  return `${minor < 0n ? "-" : ""}${absolute / 100n},${String(absolute % 100n).padStart(2, "0")}`;
}

export function formatMoney(minor: bigint, currency: string) {
  const [whole, fraction] = plainMoney(minor).split(",");
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ".")},${fraction} ${currency}`;
}
