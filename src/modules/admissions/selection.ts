"use server";

import { finalizeSelection } from "./final-list";
import { and, desc, eq, lte } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { applications, auditEntries, candidateReviews, candidateScores, selectionCriteria, selectionRuleVersions } from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { getActor } from "../identity/access";
import { criteriaConfig } from "./scoring";

export async function publishSelectionRules(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const eventId = z.uuid().safeParse(form.get("eventId"));
  if (!actor || !eventId.success) return "Etkinlik veya oturum geçersiz.";
  try {
    const criteria = criteriaConfig.parse(JSON.parse(String(form.get("criteria"))));
    const bonus = z.coerce.number().int().min(0).max(100);
    const classBonus = bonus.parse(form.get("classBonus"));
    const rejectionBonus = bonus.parse(form.get("rejectionBonus"));
    const tieBreak = z.enum(["submitted", "gpa"]).parse(form.get("tieBreak") ?? "submitted");
    const classes = z.array(z.number().int().min(1).max(20)).max(20).parse(
      String(form.get("classes") || "").split(",").map((part) => part.trim()).filter(Boolean).map(Number),
    );
    await getDb().transaction(async (tx) => {
      const event = await lockOrganizer(tx, eventId.data, actor.userId);
      if (event.selectionFinalizedAt) throw new DomainError("Seçim kesinleşti.");
      if (event.status === "archived") throw new DomainError("Arşivdeki etkinlik değiştirilemez.");
      const [last] = await tx.select({ version: selectionRuleVersions.version }).from(selectionRuleVersions)
        .where(eq(selectionRuleVersions.eventId, eventId.data)).orderBy(desc(selectionRuleVersions.version)).limit(1);
      const [rule] = await tx.insert(selectionRuleVersions).values({
        eventId: eventId.data, version: (last?.version ?? 0) + 1, classPriorityYears: [...new Set(classes)], classBonus, rejectionBonus, tieBreak,
        previousRejectionPriority: form.get("previousRejection") === "on", publishedAt: new Date(),
      }).returning();
      await tx.insert(selectionCriteria).values(criteria.map((item) => ({
        eventId: eventId.data, ruleVersionId: rule.id, label: item.label, weight: String(item.weight),
        minScore: String(item.min), maxScore: String(item.max),
      })));
      await tx.insert(auditEntries).values({
        eventId: eventId.data, actorId: actor.userId, action: "selection.rules.publish", resourceType: "selection_rule", resourceId: rule.id,
      });
    });
    revalidatePath(`/panel/etkinlikler/${eventId.data}/basvurular`);
    return "Yeni ölçüt sürümü yayınlandı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Ölçütleri kontrol et. Ağırlık toplamı 100, puan üst sınırı alt sınırdan büyük olmalı.";
  }
}

export async function scoreApplicant(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({
    eventId: z.uuid(), applicationId: z.uuid(), ruleId: z.uuid(), note: z.string().trim().max(2000),
  }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Başvuru veya değerlendirme geçersiz.";
  const { eventId, applicationId, ruleId, note } = input.data;
  try {
    await getDb().transaction(async (tx) => {
      const event = await lockOrganizer(tx, eventId, actor.userId);
      const [application] = await tx.select({ status: applications.status }).from(applications)
        .where(and(eq(applications.id, applicationId), eq(applications.eventId, eventId))).for("update");
      if (event.selectionFinalizedAt || event.status !== "published" || !application || !["submitted", "under_review", "waitlisted"].includes(application.status)) {
        throw new DomainError("Başvuru değerlendirmeye açık değil.");
      }
      const [rule] = await tx.select().from(selectionRuleVersions)
        .where(and(eq(selectionRuleVersions.eventId, eventId), lte(selectionRuleVersions.publishedAt, new Date())))
        .orderBy(desc(selectionRuleVersions.version)).limit(1);
      if (rule?.id !== ruleId) throw new DomainError("Ölçütler değişti. Sayfayı yenileyip tekrar dene.");
      const criteria = await tx.select().from(selectionCriteria).where(eq(selectionCriteria.ruleVersionId, ruleId));
      if (!criteria.length) throw new DomainError("Önce ölçütleri yayınla.");
      const values = criteria.map((criterion) => {
        const raw = form.get(`score.${criterion.id}`);
        const value = typeof raw === "string" && raw.trim() ? Number(raw) : NaN;
        if (!Number.isFinite(value) || value < Number(criterion.minScore) || value > Number(criterion.maxScore)) {
          throw new DomainError(`${criterion.label} puanı geçerli aralıkta olmalı.`);
        }
        return { eventId, criterionId: criterion.id, score: value.toFixed(4) };
      });
      const completedAt = new Date();
      const [review] = await tx.insert(candidateReviews).values({
        eventId, applicationId, ruleVersionId: ruleId, organizerId: actor.userId, privateNote: note, completedAt,
      }).onConflictDoUpdate({
        target: [candidateReviews.applicationId, candidateReviews.ruleVersionId, candidateReviews.organizerId],
        set: { privateNote: note, completedAt },
      }).returning();
      await tx.insert(auditEntries).values({
        eventId, actorId: actor.userId, resourceType: "candidate_review", resourceId: review.id,
        action: "selection.review.saved",
      });
      await tx.delete(candidateScores).where(eq(candidateScores.reviewId, review.id));
      await tx.insert(candidateScores).values(values.map((value) => ({ ...value, reviewId: review.id })));
    });
    revalidatePath(`/panel/etkinlikler/${eventId}/basvurular`);
    return "Değerlendirmen kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Puanlar kaydedilemedi.";
  }
}

export async function confirmSelection(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({
    eventId: z.uuid(), digest: z.string().regex(/^[a-f0-9]{64}$/), reason: z.string().trim().min(3).max(1500),
  }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Etkinlik, önizleme veya gerekçe geçersiz.";
  try {
    const { eventId, digest, reason } = input.data;
    await finalizeSelection(actor.userId, eventId, digest, reason);
    revalidatePath(`/panel/etkinlikler/${eventId}/basvurular`);
    revalidatePath("/");
    return "Liste kesinleşti. Bildirimler sıraya alındı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Liste kaydedilemedi.";
  }
}
