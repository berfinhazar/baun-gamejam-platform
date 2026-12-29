import { membersWithRoles, notify, type Transaction } from "../notifications/service";

/** Talebi üstlenen biri varsa yalnız ona, yoksa etkinliğin destek verebilecek ekibine bildirir. */
export async function notifySupportStaff(tx: Transaction, eventId: string, body: string, responderId?: string | null) {
  const staff = await membersWithRoles(tx, eventId, ["organizer", "instructor", "assistant"]);
  const assigned = staff.filter(({ id }) => id === responderId);
  await notify(tx, eventId, (assigned.length ? assigned : staff).map(({ id }) => id), "support", body);
}
