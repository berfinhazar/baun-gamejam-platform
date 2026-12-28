import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

const id = (sequence: number) => `c0de0000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
const eventId = id(100);

/** Synthetic data only. Adds a transcript criterion and marks synthetic applicants as consenting to AI scoring. */
export async function seedDemoSelection<Result extends PgQueryResultHKT>(db: PgDatabase<Result>, now = new Date()) {
  await db.transaction(async tx => {
    await tx.update(schema.applications).set({ aiConsentAt: now }).where(and(eq(schema.applications.eventId, eventId),
      isNull(schema.applications.aiConsentAt), sql`${schema.applications.id}::text like 'c0de0000-%'`));
    const [event] = await tx.select({ finalized: schema.events.selectionFinalizedAt }).from(schema.events)
      .where(eq(schema.events.id, eventId)).for("update");
    const versions = await tx.select({ version: schema.selectionRuleVersions.version }).from(schema.selectionRuleVersions)
      .where(eq(schema.selectionRuleVersions.eventId, eventId));
    const [review] = await tx.select({ id: schema.candidateReviews.id }).from(schema.candidateReviews)
      .where(and(eq(schema.candidateReviews.eventId, eventId), isNotNull(schema.candidateReviews.completedAt))).limit(1);
    // A new version would discard scores and rules the organizer already saved.
    if (!event || event.finalized || versions.length !== 1 || versions[0].version !== 1 || review) return;
    await tx.insert(schema.selectionRuleVersions).values({
      id: id(910), eventId, version: 2, classPriorityYears: [2, 3], previousRejectionPriority: true,
      classBonus: 5, rejectionBonus: 3, publishedAt: now,
    });
    const criteria = [["Motivasyon", "35"], ["Deneyim ve portfolyo", "30"], ["Teknik hazırlık", "20"], ["Akademik başarı (GANO)", "15"]] as const;
    await tx.insert(schema.selectionCriteria).values(criteria.map(([label, weight], index) => ({
      id: id(2100 + index), eventId, ruleVersionId: id(910), label, weight, minScore: "0", maxScore: "10",
    })));
  });
}
