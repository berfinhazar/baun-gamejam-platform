import { and, desc, eq, isNotNull, lte, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { applications, candidateReviews, candidateScores, events, selectionCriteria, selectionRuleVersions } from "../../db/schema";

export async function currentSelection(eventId: string) {
  const db = getDb();
  const [rule] = await db.select().from(selectionRuleVersions).where(and(eq(selectionRuleVersions.eventId, eventId),
    lte(selectionRuleVersions.publishedAt, new Date()))).orderBy(desc(selectionRuleVersions.version)).limit(1);
  if (!rule) return null;
  const criteria = await db.select().from(selectionCriteria).where(eq(selectionCriteria.ruleVersionId, rule.id)).orderBy(selectionCriteria.label);
  return { rule, criteria };
}

/** Query only from an organizer-authorized page. Private notes never enter this aggregate. */
export async function selectionScores(eventId: string, ruleId: string, userId: string) {
  const db = getDb();
  const weighted = sql<number>`sum((${candidateScores.score} - ${selectionCriteria.minScore}) /
    (${selectionCriteria.maxScore} - ${selectionCriteria.minScore}) * ${selectionCriteria.weight})`.mapWith(Number);
  const reviews = db.select({ applicationId: candidateReviews.applicationId, score: weighted.as("score") })
    .from(candidateReviews).innerJoin(candidateScores, eq(candidateScores.reviewId, candidateReviews.id))
    .innerJoin(selectionCriteria, and(eq(selectionCriteria.id, candidateScores.criterionId), eq(selectionCriteria.ruleVersionId, ruleId)))
    .where(and(eq(candidateReviews.eventId, eventId), eq(candidateReviews.ruleVersionId, ruleId), isNotNull(candidateReviews.completedAt)))
    .groupBy(candidateReviews.id, candidateReviews.applicationId).as("review_scores");
  const [summary, own] = await Promise.all([
    db.select({ applicationId: reviews.applicationId, score: sql<number>`avg(${reviews.score})`.mapWith(Number),
      reviews: sql<number>`count(*)`.mapWith(Number) }).from(reviews).groupBy(reviews.applicationId),
    db.select({ applicationId: candidateReviews.applicationId, note: candidateReviews.privateNote,
      criterionId: candidateScores.criterionId, score: candidateScores.score }).from(candidateReviews)
      .leftJoin(candidateScores, eq(candidateScores.reviewId, candidateReviews.id)).where(and(
        eq(candidateReviews.eventId, eventId), eq(candidateReviews.ruleVersionId, ruleId), eq(candidateReviews.organizerId, userId))),
  ]);
  return { summary, own };
}

export function wasRejectedBefore(year: number) {
  return sql<boolean>`exists (
    select 1 from ${applications} previous_application
    inner join ${events} previous_event on previous_event.id = previous_application.event_id
    where previous_application.student_id = ${applications.studentId}
      and previous_event.year < ${year}
      and previous_application.status = 'rejected'
  )`;
}
