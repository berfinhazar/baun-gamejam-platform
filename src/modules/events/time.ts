const local = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const defaultZone = "Europe/Istanbul";

function offsetAt(moment: Date, timeZone: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(moment).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(moment.getTime() / 1000) * 1000;
}

/** datetime-local değerini etkinliğin saat diliminden UTC'ye çevirir. */
export function fromLocal(value: string, timeZone = defaultZone) {
  const wall = new Date(value + ":00Z").getTime();
  const guess = wall - offsetAt(new Date(wall), timeZone);
  // Yaz saati geçişinde ilk tahminin farkı değişebilir.
  return new Date(wall - offsetAt(new Date(guess), timeZone));
}

export function toLocal(date: Date | null | undefined, timeZone = defaultZone) {
  if (!date) return undefined;
  return new Date(date.getTime() + offsetAt(date, timeZone)).toISOString().slice(0, 16);
}

/** Formdaki datetime-local değerlerini, şemaların beklediği ISO biçimine getirir. */
export function localized(form: FormData, timeZone = defaultZone) {
  return Object.fromEntries([...form].map(([key, value]) =>
    [key, typeof value === "string" && local.test(value) ? fromLocal(value, timeZone).toISOString() : value]));
}
