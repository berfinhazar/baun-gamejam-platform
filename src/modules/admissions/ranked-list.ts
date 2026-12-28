import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { aiAssessments, applications, departments, eventCategories, events, selectionRuleVersions, studentVerifications } from "../../db/schema";
import { selectionScores, wasRejectedBefore } from "./ranking";

export const openStatuses = ["submitted", "under_review", "waitlisted"] as const;
type Rule = typeof selectionRuleVersions.$inferSelect;

export async function latestRule<Result extends PgQueryResultHKT>(db: PgDatabase<Result>, eventId: string): Promise<Rule | undefined> {
  const [rule] = await db.select().from(selectionRuleVersions)
    .where(and(eq(selectionRuleVersions.eventId, eventId), lte(selectionRuleVersions.publishedAt, new Date())))
    .orderBy(desc(selectionRuleVersions.version)).limit(1);
  return rule;
}

/** Best to worst. Organizer scores replace the AI suggestion. Call only after an organizer check. */
export async function rankedCandidates<Result extends PgQueryResultHKT>(
  db: PgDatabase<Result>, event: { id: string; year: number }, rule: Rule | undefined,
) {
  const summary = selectionScores(event.id, rule?.id ?? null);
  const classes = Array.isArray(rule?.classPriorityYears) ? rule.classPriorityYears as number[] : [];
  const classBonus = classes.length ? sql`case when ${inArray(applications.classYear, classes)} then ${rule?.classBonus ?? 0}::integer else 0 end` : sql`0`;
  const rejectionBonus = rule?.previousRejectionPriority
    ? sql`case when ${wasRejectedBefore(event.year)} then ${rule.rejectionBonus}::integer else 0 end` : sql`0`;
  const bonus = sql<number>`(${classBonus} + ${rejectionBonus})`;
  const total = sql<number | null>`(coalesce(${summary.score}, ${aiAssessments.score}) + ${bonus})`;
  const rows = await db.select({
    id: applications.id, name: applications.fullName, categoryId: applications.categoryId, category: eventCategories.label,
    department: departments.name, classYear: applications.classYear, gpa: applications.gpa, status: applications.status,
    transcriptId: applications.transcriptId, consent: applications.aiConsentAt, submittedAt: applications.submittedAt,
    assessmentId: aiAssessments.id, aiState: aiAssessments.state, aiScore: aiAssessments.score, aiSummary: aiAssessments.summary,
    aiFlags: aiAssessments.flags, aiError: aiAssessments.errorCode, aiModel: aiAssessments.model, githubState: aiAssessments.githubState,
    human: summary.score, reviews: summary.reviews, bonus: bonus.mapWith(Number), total,
    evidence: sql<string>`coalesce((select v.status from ${studentVerifications} v
      where v.application_id = ${applications.id} and v.evidence_id = ${applications.transcriptId}
      order by v.reviewed_at desc, v.id desc limit 1), 'pending')`,
  }).from(applications)
    .innerJoin(eventCategories, eq(eventCategories.id, applications.categoryId))
    .innerJoin(departments, eq(departments.id, applications.departmentId))
    .leftJoin(summary, eq(summary.applicationId, applications.id))
    .leftJoin(aiAssessments, and(eq(aiAssessments.applicationId, applications.id),
      rule ? eq(aiAssessments.ruleVersionId, rule.id) : sql`false`))
    .where(eq(applications.eventId, event.id))
    .orderBy(sql`${total} desc nulls last`, ...(rule?.tieBreak === "gpa" ? [sql`${applications.gpa} desc nulls last`] : []),
      applications.submittedAt, applications.id);
  const position = new Map<string, number>();
  return rows.map(row => {
    const value = row.total === null ? null : Number(row.total);
    const open = (openStatuses as readonly string[]).includes(row.status);
    let rank: number | null = null;
    if (value !== null && row.status !== "withdrawn") {
      rank = (position.get(row.categoryId) ?? 0) + 1;
      position.set(row.categoryId, rank);
    }
    return { ...row, open, rank, total: value, aiScore: row.aiScore === null ? null : Number(row.aiScore),
      ready: row.evidence === "verified" && row.gpa !== null };
  });
}
