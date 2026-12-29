import { defaultZone, toLocal } from "../modules/events/time";

/** Etkinliğin saat diliminde tarih ve saat seçici. */
export function DateField({ name, label, value, timeZone = defaultZone, required = true }: {
  name: string; label: string; value?: Date | null; timeZone?: string; required?: boolean;
}) {
  return <label>{label}<input type="datetime-local" name={name} defaultValue={toLocal(value, timeZone)} required={required} /></label>;
}
