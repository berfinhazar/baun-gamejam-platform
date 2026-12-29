"use server";

import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import {
  auditEntries, budgetCategories, budgetEntries, budgets, eventRoles, payouts,
  trainingAssignments, trainingRates, trainingSessions, users,
} from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { eventZone } from "../events/guard";
import { money, plainMoney } from "../events/money";
import { localized } from "../events/time";
import { getActor } from "../identity/access";
import { calculatePayout } from "./rules";

const currency = z.string().regex(/^[A-Z]{3}$/);
const when = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const sessionId = z.uuid();
const minutes = z.coerce.number().int().min(0).max(10_080);
const noted = z.string().trim().max(1000);
const organizerInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("assign"), sessionId, email: z.email(), role: z.enum(["instructor", "assistant"]) }),
  z.object({ operation: z.literal("actual"), sessionId, minutes }),
  z.object({ operation: z.literal("rate"), assignmentId: z.uuid(), rate: money, currency, effectiveAt: when }),
  z.object({ operation: z.literal("approve"), assignmentId: z.uuid(), reason: noted }),
  z.object({ operation: z.literal("paid"), assignmentId: z.uuid(), payoutId: z.uuid(), note: noted }),
]);

export async function manageTraining(_: string, data: FormData) {
  const actor = await getActor(await headers());
  const eventId = z.uuid().safeParse(data.get("eventId"));
  const payload = organizerInput.safeParse(localized(data, eventId.success ? await eventZone(eventId.data) : undefined));
  if (!actor || !eventId.success || !payload.success) return "Seçilen oturum ve alanları kontrol et.";
  const scope = eventId.data;
  const input = payload.data;
  try {
    await getDb().transaction(async (tx) => {
      const event = await lockOrganizer(tx, scope, actor.userId);
      if (event.status === "archived") throw new DomainError("Arşivlenen etkinliğin eğitim kayıtları değiştirilemez.");
      const now = new Date();
      if (input.operation === "assign" || input.operation === "actual") {
        const [session] = await tx.select().from(trainingSessions)
          .where(and(eq(trainingSessions.id, input.sessionId), eq(trainingSessions.eventId, scope)));
        if (!session) throw new DomainError("Eğitim bu etkinliğe ait değil.");
        if (input.operation === "actual") {
          if (session.endsAt > now) throw new DomainError("Gerçekleşen süre oturum bittikten sonra kaydedilir.");
          await tx.update(trainingSessions).set({ actualMinutes: input.minutes }).where(eq(trainingSessions.id, session.id));
          await tx.insert(auditEntries).values({ eventId: scope, actorId: actor.userId, action: "training.actual-duration",
            resourceType: "training_session", resourceId: session.id, reason: `${session.actualMinutes ?? "-"} → ${input.minutes} dk` });
          return;
        }
        const [instructor] = await tx.select({ id: users.id }).from(users).innerJoin(eventRoles, eq(eventRoles.userId, users.id))
          .where(and(eq(users.active, true), eq(users.email, input.email.toLowerCase()), eq(eventRoles.eventId, scope),
            eq(eventRoles.role, input.role), isNull(eventRoles.revokedAt)));
        if (!instructor) throw new DomainError("Hesaba önce ilgili etkinlik rolünü ata.");
        await tx.insert(trainingAssignments).values({ eventId: scope, sessionId: session.id, instructorId: instructor.id, role: input.role }).onConflictDoNothing();
        await tx.insert(auditEntries).values({ eventId: scope, actorId: actor.userId, action: "training.assign",
          resourceType: "training_session", resourceId: session.id, reason: input.role });
        return;
      }
      const [assigned] = await tx.select({ session: trainingSessions, assignmentId: trainingAssignments.id })
        .from(trainingAssignments).innerJoin(trainingSessions, eq(trainingSessions.id, trainingAssignments.sessionId))
        .where(and(eq(trainingAssignments.id, input.assignmentId), eq(trainingAssignments.eventId, scope)));
      if (!assigned) throw new DomainError("Eğitmen ataması bulunamadı.");
      if (input.operation === "rate") {
        await tx.insert(trainingRates).values({ eventId: scope, assignmentId: assigned.assignmentId,
          currency: input.currency, rateMinor: input.rate, effectiveAt: input.effectiveAt });
        await tx.insert(auditEntries).values({ eventId: scope, actorId: actor.userId, action: "training.rate",
          resourceType: "training_assignment", resourceId: assigned.assignmentId, reason: `Saatlik ${plainMoney(input.rate)} ${input.currency}` });
        return;
      }
      const [latest] = await tx.select().from(payouts).where(eq(payouts.assignmentId, assigned.assignmentId))
        .orderBy(desc(payouts.version)).limit(1).for("update");
      if (input.operation === "approve") {
        const duration = assigned.session.actualMinutes;
        if (duration === null) throw new DomainError("Önce gerçekleşen süreyi kaydet.");
        if (latest?.status === "paid") throw new DomainError("Ödenen kayıt değiştirilemez.");
        if (latest && input.reason.length < 3) throw new DomainError("Düzeltme için gerekçe gir.");
        const [rate] = await tx.select().from(trainingRates).where(and(eq(trainingRates.assignmentId, assigned.assignmentId),
          lte(trainingRates.effectiveAt, assigned.session.startsAt))).orderBy(desc(trainingRates.effectiveAt)).limit(1);
        if (!rate) throw new DomainError("Eğitim tarihinde geçerli bir saatlik tarife tanımla.");
        if (latest && latest.rateId === rate.id && latest.approvedMinutes === duration) throw new DomainError("Aynı süre ve tarife zaten onaylı.");
        const [approved] = await tx.insert(payouts).values({
          eventId: scope, assignmentId: assigned.assignmentId, rateId: rate.id, version: (latest?.version ?? 0) + 1,
          approvedMinutes: duration, hourlyRateMinor: rate.rateMinor, currency: rate.currency,
          amountMinor: calculatePayout(rate.rateMinor, duration), approvedAt: now, approvedBy: actor.userId,
          status: "approved", correctionReason: latest ? input.reason : null,
        }).returning({ id: payouts.id });
        await tx.insert(auditEntries).values({ eventId: scope, actorId: actor.userId, action: latest ? "payout.correct" : "payout.approve",
          resourceType: "payout", resourceId: approved.id, reason: input.reason || null });
        return;
      }
      if (!latest || latest.id !== input.payoutId || latest.status !== "approved") throw new DomainError("Yalnızca son onaylı sürüm ödenebilir.");
      const [budget] = await tx.select().from(budgets).where(eq(budgets.eventId, scope));
      if (!budget || budget.currency !== latest.currency) throw new DomainError("Ödeme para birimiyle eşleşen etkinlik bütçesi oluştur.");
      const [category] = await tx.insert(budgetCategories).values({ eventId: scope, budgetId: budget.id, direction: "expense", label: "Eğitmen hakedişi" })
        .onConflictDoUpdate({ target: [budgetCategories.budgetId, budgetCategories.direction, budgetCategories.label], set: { label: "Eğitmen hakedişi" } }).returning();
      await tx.insert(budgetEntries).values({ eventId: scope, categoryId: category.id, payoutId: latest.id,
        description: `${assigned.session.title} eğitmen hakedişi`, amountMinor: latest.amountMinor, bookedAt: now });
      await tx.update(payouts).set({ status: "paid", paidAt: now, note: input.note || null }).where(eq(payouts.id, latest.id));
      await tx.insert(auditEntries).values({ eventId: scope, actorId: actor.userId, action: "payout.pay", resourceType: "payout",
        resourceId: latest.id, reason: input.note || null });
    });
    revalidatePath(`/panel/etkinlikler/${scope}/egitim`);
    return "Eğitim işlemi kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Eğitim işlemi kaydedilemedi.";
  }
}
