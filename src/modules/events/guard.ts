import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { getDb } from "../../db/client";
import { events } from "../../db/schema";
import { getActor } from "../identity/access";
import { canAccess } from "../identity/policy";
import { defaultZone } from "./time";

/** Organizatör sayfalarının ortak denetimi. Yetkisiz etkinlik, var olmayan etkinlikle aynı yanıtı alır. */
export async function organizerPage(params: Promise<{ id: string }>) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();
  const [event] = await getDb().select().from(events).where(eq(events.id, id));
  if (!event) notFound();
  return { actor, id, event };
}

export const eventZone = cache(async (eventId: string) => {
  const [event] = await getDb().select({ timezone: events.timezone }).from(events).where(eq(events.id, eventId));
  return event?.timezone ?? defaultZone;
});
