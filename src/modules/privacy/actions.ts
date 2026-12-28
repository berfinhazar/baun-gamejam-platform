"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, retentionPolicies } from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { getActor } from "../identity/access";
import { retentionCategories, type RetentionCategory } from "./retention";

const input = z.object({ eventId: z.uuid(), category: z.enum(Object.keys(retentionCategories) as [RetentionCategory, ...RetentionCategory[]]),
  retainDays: z.coerce.number().int().min(30).max(3650) });

export async function saveRetention(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!actor || !parsed.success) return "Süre 30 ile 3650 gün arasında olmalı.";
  const { eventId, category, retainDays } = parsed.data;
  try {
    await getDb().transaction(async (tx) => {
      await lockOrganizer(tx, eventId, actor.userId);
      await tx.insert(retentionPolicies).values({ eventId, category, retainDays })
        .onConflictDoUpdate({ target: [retentionPolicies.eventId, retentionPolicies.category], set: { retainDays } });
      await tx.insert(auditEntries).values({ eventId, actorId: actor.userId, action: "retention.configure", resourceType: "event", resourceId: eventId,
        reason: `${retentionCategories[category].label} · ${retainDays} gün` });
    });
    revalidatePath(`/panel/etkinlikler/${eventId}/denetim`);
    return "Saklama süresi kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Saklama süresi kaydedilemedi.";
  }
}
