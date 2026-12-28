"use server";

import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, eventRoles, events, supportMessages, supportRequests, teamMembers, users } from "../../db/schema";
import { DomainError } from "../events/service";
import { getActor } from "../identity/access";
import { notify } from "../notifications/service";

const input = z.object({
  requestId: z.uuid(), body: z.string().trim().max(6000), status: z.enum(["open", "in_progress", "resolved"]),
});

/** Etkinliğin organizatörü, eğitmeni veya yardımcısı talebi üstlenir, yanıtlar ve kapatır. */
export async function answerSupport(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!actor || !parsed.success) return "Yanıtı ve oturumunu kontrol et.";
  const { requestId, body, status } = parsed.data;
  try {
    await getDb().transaction(async (tx) => {
      const [request] = await tx.select().from(supportRequests).where(eq(supportRequests.id, requestId)).for("update");
      const [role] = request ? await tx.select({ id: eventRoles.id }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
        .innerJoin(events, eq(events.id, eventRoles.eventId))
        .where(and(eq(eventRoles.eventId, request.eventId), eq(eventRoles.userId, actor.userId), inArray(eventRoles.role, ["organizer", "instructor", "assistant"]),
          isNull(eventRoles.revokedAt), eq(users.active, true), eq(events.status, "published"))).limit(1) : [];
      if (!role) throw new DomainError("Destek talebi bulunamadı.");
      if (!body && status === request.status) throw new DomainError("Yanıt yaz veya durumu değiştir.");
      if (body) await tx.insert(supportMessages).values({ eventId: request.eventId, requestId, authorId: actor.userId, body });
      await tx.update(supportRequests).set({ status, responderId: actor.userId }).where(eq(supportRequests.id, requestId));
      await tx.insert(auditEntries).values({ eventId: request.eventId, actorId: actor.userId, action: `support.${status}`, resourceType: "support_request", resourceId: requestId });
      const team = await tx.select({ id: teamMembers.userId }).from(teamMembers)
        .where(and(eq(teamMembers.teamId, request.teamId), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));
      await notify(tx, request.eventId, team.map(({ id }) => id), "support",
        body ? `Destek talebin yanıtlandı: ${request.subject}` : `Destek talebinin durumu değişti: ${request.subject}`);
    });
    revalidatePath("/panel/destek");
    return "Talep güncellendi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Talep güncellenemedi.";
  }
}
