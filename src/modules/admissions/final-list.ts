import { createHash } from "node:crypto";
import { and, count, desc, eq, gt, inArray, isNotNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import {
  applications, auditEntries, candidateReviews, eventCategories, eventRuleVersions, events,
  invitations, selectionDecisions, selectionRuleVersions, studentVerifications,
} from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { selectionScores, wasRejectedBefore } from "./ranking";
import { persistDecision } from "./review";

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function categorySeats(db: Transaction, eventId: string, now: Date) {
  const occupied = db.select({ categoryId: applications.categoryId, seats: count().as("seats") })
    .from(invitations).innerJoin(applications, eq(invitations.applicationId, applications.id))
    .where(and(eq(invitations.eventId, eventId), or(eq(invitations.status, "confirmed"),
      and(eq(invitations.status, "pending"), gt(invitations.expiresAt, now)))))
    .groupBy(applications.categoryId).as("occupied");
  return db.select({
    id: eventCategories.id, label: eventCategories.label, capacity: eventCategories.capacity,
    occupied: sql<number>`coalesce(${occupied.seats}, 0)`.mapWith(Number),
  }).from(eventCategories).leftJoin(occupied, eq(occupied.categoryId, eventCategories.id))
    .where(eq(eventCategories.eventId, eventId)).orderBy(eventCategories.label, eventCategories.id);
}

async function buildPreview(tx: Transaction, event: typeof events.$inferSelect) {
  const now = new Date();
  const eventId = event.id;
  if (event.status !== "published" || event.selectionFinalizedAt) throw new DomainError("Seçim kapalı.");
  const [rule] = await tx.select().from(selectionRuleVersions)
    .where(and(eq(selectionRuleVersions.eventId, eventId), lte(selectionRuleVersions.publishedAt, now)))
    .orderBy(desc(selectionRuleVersions.version)).limit(1);
  const [config] = await tx.select().from(eventRuleVersions)
    .where(and(eq(eventRuleVersions.eventId, eventId), lte(eventRuleVersions.publishedAt, now)))
    .orderBy(desc(eventRuleVersions.version)).limit(1);
  if (!rule || !config) throw new DomainError("Önce seçim kurallarını ve davet ayarlarını yayınla.");
  const categories = await categorySeats(tx, eventId, now);
  const summary = selectionScores(eventId, rule.id);
  const classes = Array.isArray(rule.classPriorityYears) ? rule.classPriorityYears : [];
  const classMatches = classes.length ? inArray(applications.classYear, classes) : sql`false`;
  const previous = rule.previousRejectionPriority ? wasRejectedBefore(event.year) : sql`false`;
  const total = sql<string>`${summary.score}
    + case when ${classMatches} then ${rule.classBonus}::integer else 0 end
    + case when ${previous} then ${rule.rejectionBonus}::integer else 0 end`;
  const rows = await tx.select({
    id: applications.id, name: applications.fullName, categoryId: applications.categoryId, status: applications.status,
    gpa: applications.gpa, submittedAt: applications.submittedAt, evidenceId: applications.transcriptId,
    total, reviews: summary.reviews,
    reviewed: sql<string>`(select max(r.completed_at) from ${candidateReviews} r
      where r.application_id = ${applications.id} and r.rule_version_id = ${rule.id})`,
    verified: sql<boolean>`${applications.gpa} is not null and (select v.status = 'verified' from ${studentVerifications} v
      where v.application_id = ${applications.id} and v.evidence_id = ${applications.transcriptId}
      order by v.reviewed_at desc, v.id desc limit 1)`,
  }).from(applications).leftJoin(summary, eq(summary.applicationId, applications.id))
    .where(and(eq(applications.eventId, eventId), inArray(applications.status, ["submitted", "under_review", "waitlisted"])))
    .orderBy(applications.categoryId, desc(total), ...(rule.tieBreak === "gpa" ? [desc(applications.gpa)] : []),
      applications.submittedAt, applications.id);
  const digest = createHash("sha256").update(JSON.stringify({ eventId, rule, config, categories, rows })).digest("hex");
  const blocked = rows.filter(row => !row.verified || row.total == null);
  const groups = categories.map(category => ({
    ...category,
    candidates: rows.filter(row => row.categoryId === category.id && row.verified && row.total != null)
      .map((row, index) => ({
        ...row, rank: index + 1,
        decision: index < category.capacity - category.occupied ? "accepted" as const : "waitlisted" as const,
      })),
  }));
  return { digest, groups, blocked, ruleVersionId: rule.id, count: rows.length };
}

export function previewSelection(actorId: string, eventId: string) {
  return getDb().transaction(async tx => buildPreview(tx, await lockOrganizer(tx, eventId, actorId)));
}

export function finalizeSelection(actorId: string, eventId: string, digest: string, reason: string) {
  return getDb().transaction(async tx => {
    const event = await lockOrganizer(tx, eventId, actorId);
    const preview = await buildPreview(tx, event);
    if (digest !== preview.digest) throw new DomainError("Liste değişti. Sayfayı yenileyip önizlemeyi kontrol et.");
    if (preview.blocked.length || !preview.count) throw new DomainError("Tüm adayların belge ve puan incelemesini tamamla.");
    for (const group of preview.groups) {
      for (const row of group.candidates) {
        await persistDecision(tx, event, actorId, row.id, row.decision, reason, {
          rank: row.rank, totalScore: row.total, ruleVersionId: preview.ruleVersionId,
        });
      }
    }
    await tx.update(events).set({ selectionFinalizedAt: new Date(), selectionFinalizedBy: actorId }).where(eq(events.id, eventId));
    await tx.insert(auditEntries).values({
      eventId, actorId, action: "selection.finalized", resourceType: "event", resourceId: eventId, reason,
    });
  });
}

export async function promoteReserves() {
  const db = getDb();
  const pending = await db.selectDistinct({ id: events.id }).from(events)
    .innerJoin(applications, eq(applications.eventId, events.id))
    .where(and(isNotNull(events.selectionFinalizedAt), eq(events.status, "published"), eq(applications.status, "waitlisted")));
  for (const { id } of pending) {
    await db.transaction(async tx => {
      const [event] = await tx.select().from(events).where(and(eq(events.id, id), eq(events.status, "published")))
        .for("update", { skipLocked: true });
      if (!event?.selectionFinalizedBy) return;
      for (const category of await categorySeats(tx, id, new Date())) {
        const available = category.capacity - category.occupied;
        if (available <= 0) continue;
        const reserves = await tx.select({
          id: applications.id, rank: selectionDecisions.rank, totalScore: selectionDecisions.totalScore,
          ruleVersionId: selectionDecisions.ruleVersionId,
        }).from(applications).innerJoin(selectionDecisions, eq(selectionDecisions.applicationId, applications.id))
          .where(and(eq(applications.categoryId, category.id), eq(applications.status, "waitlisted"),
            eq(selectionDecisions.status, "waitlisted"), isNotNull(selectionDecisions.rank)))
          .orderBy(selectionDecisions.rank, applications.id).limit(available);
        for (const row of reserves) {
          if (!row.rank || !row.totalScore || !row.ruleVersionId) continue;
          await persistDecision(tx, event, event.selectionFinalizedBy, row.id, "accepted",
            "Boş kontenjana kesinleşmiş yedek sırasından otomatik davet.", {
              rank: row.rank, totalScore: row.totalScore, ruleVersionId: row.ruleVersionId,
            });
        }
      }
    }).catch(() => console.error("Yedek davetleri yeniden denenecek.", id));
  }
}
