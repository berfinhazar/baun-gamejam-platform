"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, awardCategories, awardResults, eventRoles, events, juryAssignments, juryCriteria, juryReviews, juryRubrics, juryScores,
  jurySelections, publicVotes, users } from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { getActor } from "../identity/access";
import { localized } from "../events/time";

const ranges = z.array(z.object({
  label: z.string().min(1).max(100), weight: z.number().int().positive().max(100),
  min: z.number().int().min(0).max(1000), max: z.number().int().min(1).max(1000),
}).refine(({ min, max }) => max > min)).min(1).max(20)
  .refine((items) => items.reduce((total, { weight }) => total + weight, 0) === 100);

const operations = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("rubric"), eventId: z.uuid(), name: z.string().trim().min(1).max(100),
    resultsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)), criteria: z.string() }),
  z.object({ operation: z.literal("assignment"), eventId: z.uuid(), email: z.email(), rubricId: z.uuid(), selectionId: z.uuid() }),
  z.object({ operation: z.literal("results"), eventId: z.uuid(), awardId: z.uuid() }),
]);

export async function juryAdmin(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const scope = z.uuid().safeParse(form.get("eventId"));
  const [zone] = scope.success ? await getDb().select({ timezone: events.timezone }).from(events).where(eq(events.id, scope.data)) : [];
  const parsed = operations.safeParse(localized(form, zone?.timezone));
  if (!actor || !parsed.success) return "Jüri alanlarını kontrol et.";
  const input = parsed.data;
  try {
    await getDb().transaction(async (tx) => {
      const event = await lockOrganizer(tx, input.eventId, actor.userId);
      if (event.status === "archived") throw new DomainError("Arşiv değiştirilemez.");

      if (input.operation === "rubric") {
        const criteria = ranges.safeParse(JSON.parse(input.criteria));
        if (!criteria.success) throw new DomainError("Geçerli puan aralıkları gir. Ağırlık toplamı 100 olmalıdır.");
        const [award] = await tx.insert(awardCategories).values({
          eventId: input.eventId, name: input.name, resultsAt: input.resultsAt, kind: "jury", tieBreakRule: "shared_rank",
        }).returning();
        const [rubric] = await tx.insert(juryRubrics).values({ eventId: input.eventId, awardId: award.id, version: 1, publishedAt: new Date() }).returning();
        await tx.insert(juryCriteria).values(criteria.data.map(({ label, weight, min, max }) => ({
          eventId: input.eventId, rubricId: rubric.id, label, weight: String(weight), minScore: String(min), maxScore: String(max),
        })));
      } else if (input.operation === "assignment") {
        const [juror] = await tx.select({ id: users.id }).from(users).innerJoin(eventRoles, eq(eventRoles.userId, users.id))
          .where(and(eq(users.email, input.email.toLowerCase()), eq(users.active, true), eq(eventRoles.eventId, input.eventId),
            eq(eventRoles.role, "juror"), isNull(eventRoles.revokedAt)));
        if (!juror) throw new DomainError("Bu etkinlikte jüri rolü olan etkin bir hesap seç.");
        const [rubric] = await tx.select({ awardId: juryRubrics.awardId }).from(juryRubrics)
          .where(and(eq(juryRubrics.eventId, input.eventId), eq(juryRubrics.id, input.rubricId)));
        if (!rubric) throw new DomainError("Jüri kriteri bulunamadı.");
        const [sealed] = await tx.select({ id: awardResults.id }).from(awardResults).where(eq(awardResults.awardId, rubric.awardId));
        if (sealed) throw new DomainError("Sonuçları kesinleştirilen kategoriye atama yapılamaz.");
        await tx.insert(juryAssignments).values({
          eventId: input.eventId, jurorId: juror.id, rubricId: input.rubricId, selectionId: input.selectionId,
        }).onConflictDoNothing();
      } else {
        const [award] = await tx.select().from(awardCategories)
          .where(and(eq(awardCategories.eventId, input.eventId), eq(awardCategories.id, input.awardId))).for("update");
        if (!award) throw new DomainError("Ödül kategorisi bulunamadı.");
        if (await tx.select({ id: awardResults.id }).from(awardResults).where(eq(awardResults.awardId, award.id)).limit(1).then((rows) => rows.length)) {
          throw new DomainError("Sonuçlar daha önce kesinleştirildi.");
        }
        const totals = new Map<string, { sum: number; count: number }>();
        if (award.kind === "public_vote") {
          if (!award.publicVoteEndsAt || award.publicVoteEndsAt > new Date()) throw new DomainError("Oylama henüz kapanmadı.");
          const votes = await tx.select({ gameId: publicVotes.gameId }).from(publicVotes).where(eq(publicVotes.awardId, award.id));
          for (const { gameId } of votes) totals.set(gameId, { sum: (totals.get(gameId)?.sum ?? 0) + 1, count: 1 });
        } else {
          const [rubric] = await tx.select().from(juryRubrics).where(eq(juryRubrics.awardId, award.id)).orderBy(desc(juryRubrics.version)).limit(1);
          if (!rubric) throw new DomainError("Jüri kriterleri bulunamadı.");
          const assignments = await tx.select({
            gameId: jurySelections.gameId, finalized: juryReviews.finalizedAt, reviewId: juryReviews.id,
          }).from(juryAssignments).innerJoin(jurySelections, eq(jurySelections.id, juryAssignments.selectionId))
            .leftJoin(juryReviews, eq(juryReviews.assignmentId, juryAssignments.id)).where(eq(juryAssignments.rubricId, rubric.id));
          if (!assignments.length || assignments.some((item) => !item.finalized)) throw new DomainError("Atanmış jüri değerlendirmelerinin tamamlanmasını bekle.");
          const entries = await tx.select({
            score: juryScores.score, reviewId: juryScores.reviewId, min: juryCriteria.minScore, max: juryCriteria.maxScore, weight: juryCriteria.weight,
          }).from(juryScores).innerJoin(juryCriteria, eq(juryCriteria.id, juryScores.criterionId))
            .where(eq(juryCriteria.rubricId, rubric.id));
          const scores = new Map<string, number>();
          for (const entry of entries) scores.set(entry.reviewId, (scores.get(entry.reviewId) ?? 0)
            + (Number(entry.score) - Number(entry.min)) / (Number(entry.max) - Number(entry.min)) * Number(entry.weight));
          for (const item of assignments) {
            const tally = totals.get(item.gameId) ?? { sum: 0, count: 0 };
            totals.set(item.gameId, { sum: tally.sum + (scores.get(item.reviewId!) ?? 0), count: tally.count + 1 });
          }
        }
        const ranked = [...totals].map(([gameId, { sum, count }]) => ({ gameId, score: Math.round(sum / count * 10_000) / 10_000 }))
          .sort((a, b) => b.score - a.score);
        if (!ranked.length) throw new DomainError("Sonuç üretmek için oy veya jüri puanı bulunmuyor.");
        let rank = 0;
        await tx.insert(awardResults).values(ranked.map(({ gameId, score }, index) => {
          if (index === 0 || ranked[index - 1].score !== score) rank = index + 1;
          return { eventId: input.eventId, awardId: award.id, gameId, totalScore: score.toFixed(4), rank, publishedAt: award.resultsAt };
        }));
      }
      await tx.insert(auditEntries).values({ eventId: input.eventId, actorId: actor.userId, action: `jury.${input.operation}`,
        resourceType: "jury", resourceId: input.operation === "results" ? input.awardId : input.operation === "assignment" ? input.selectionId : input.eventId });
    });
    revalidatePath(`/panel/etkinlikler/${input.eventId}/juri`);
    return "Jüri işlemi kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Jüri ayarları kaydedilemedi.";
  }
}

export async function scoreGame(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({ id: z.uuid(), feedback: z.string().trim().max(4000), mode: z.enum(["draft", "final"]) })
    .safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Değerlendirme geçersiz.";
  try {
    await getDb().transaction(async (tx) => {
      const [assignment] = await tx.select({ id: juryAssignments.id, eventId: juryAssignments.eventId, rubricId: juryAssignments.rubricId })
        .from(juryAssignments).innerJoin(eventRoles, and(eq(eventRoles.userId, juryAssignments.jurorId), eq(eventRoles.eventId, juryAssignments.eventId)))
        .where(and(eq(juryAssignments.id, input.data.id), eq(juryAssignments.jurorId, actor.userId),
          eq(eventRoles.role, "juror"), isNull(eventRoles.revokedAt))).for("update", { of: juryAssignments });
      if (!assignment) throw new DomainError("Atama sana ait değil.");
      const [current] = await tx.select().from(juryReviews).where(eq(juryReviews.assignmentId, assignment.id));
      if (current?.finalizedAt) throw new DomainError("Kesinleşen değerlendirme değiştirilemez.");
      const criteria = await tx.select().from(juryCriteria).where(eq(juryCriteria.rubricId, assignment.rubricId));
      if (!criteria.length) throw new DomainError("Kriter bulunamadı.");
      const final = input.data.mode === "final";
      const scores = criteria.flatMap((criterion) => {
        const raw = form.get(`score.${criterion.id}`);
        if ((raw == null || raw === "") && !final) return [];
        if (raw == null || raw === "") throw new DomainError("Kesinleştirmeden önce tüm kriterleri puanla.");
        const score = Number(raw);
        if (!Number.isFinite(score) || score < Number(criterion.minScore) || score > Number(criterion.maxScore)) {
          throw new DomainError(`${criterion.label} puanı aralık dışında.`);
        }
        return [{ criterionId: criterion.id, score: score.toFixed(4) }];
      });
      const values = { feedback: input.data.feedback, finalizedAt: final ? new Date() : null, updatedAt: new Date() };
      const [review] = await tx.insert(juryReviews).values({ assignmentId: assignment.id, eventId: assignment.eventId, ...values })
        .onConflictDoUpdate({ target: juryReviews.assignmentId, set: values }).returning();
      await tx.delete(juryScores).where(eq(juryScores.reviewId, review.id));
      if (final) await tx.insert(auditEntries).values({ eventId: assignment.eventId, actorId: actor.userId, action: "jury.review.finalize",
        resourceType: "jury_review", resourceId: review.id });
      if (scores.length) await tx.insert(juryScores).values(scores.map((score) => ({ ...score, reviewId: review.id, eventId: assignment.eventId })));
    });
    revalidatePath("/panel/juri");
    return "Değerlendirme kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Değerlendirme kaydedilemedi.";
  }
}
