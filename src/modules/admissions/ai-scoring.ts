import { setTimeout as sleep } from "node:timers/promises";
import { and, asc, count, eq, gt, inArray, isNotNull, isNull, lt, notExists, or } from "drizzle-orm";
import { getDb } from "../../db/client";
import {
  aiAssessments, aiAssessmentScores, applicationAnswers, applications, auditEntries, eventCategories, events, formFields, selectionCriteria,
} from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { githubLogin, githubRepositories } from "./github";
import { scoreWithOpenAi, scoringEnabled, ScoringError, scoringModel, type ScoringInput } from "./openai";
import { addressesModel, maskPersonal } from "./privacy";
import { latestRule, openStatuses } from "./ranked-list";

// Longer than three 90-second requests with their waits, so a live job is never claimed twice.
const leaseMs = 6 * 60_000;
const retryAfterMs = 10 * 60_000;
const maxAttempts = 5;
const dailyLimit = () => Number(process.env.AI_DAILY_LIMIT) || 1000;

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** Callers hold the event row lock, so two processes cannot queue the same applicants or exceed the limit together. */
async function enqueue(tx: Transaction, eventId: string, actorId: string | null) {
  const rule = await latestRule(tx, eventId);
  const [criterion] = rule ? await tx.select({ id: selectionCriteria.id }).from(selectionCriteria)
    .where(eq(selectionCriteria.ruleVersionId, rule.id)).limit(1) : [];
  if (!rule || !criterion) return null;
  const now = new Date();
  const abandoned = and(eq(aiAssessments.state, "processing"), lt(aiAssessments.leaseUntil, now));
  // Key and balance problems say nothing about the applicant, so they never use up the automatic attempts.
  const due = and(eq(aiAssessments.state, "failed"), lt(aiAssessments.completedAt, new Date(now.getTime() - retryAfterMs)),
    or(lt(aiAssessments.attempts, maxAttempts), inArray(aiAssessments.errorCode, ["KEY_INVALID", "QUOTA"])));
  const retried = await tx.update(aiAssessments)
    .set({ state: "queued", errorCode: null, leaseUntil: null, ...(actorId ? { requestedBy: actorId, attempts: 0 } : {}) })
    .where(and(eq(aiAssessments.eventId, eventId), eq(aiAssessments.ruleVersionId, rule.id),
      or(abandoned, actorId ? eq(aiAssessments.state, "failed") : due))).returning({ id: aiAssessments.id });
  const [{ used }] = await tx.select({ used: count() }).from(aiAssessments)
    .where(and(eq(aiAssessments.eventId, eventId), gt(aiAssessments.createdAt, new Date(now.getTime() - 86_400_000))));
  const fresh = await tx.select({ id: applications.id }).from(applications).where(and(
    eq(applications.eventId, eventId), inArray(applications.status, [...openStatuses]), isNotNull(applications.aiConsentAt),
    notExists(tx.select({ id: aiAssessments.id }).from(aiAssessments)
      .where(and(eq(aiAssessments.applicationId, applications.id), eq(aiAssessments.ruleVersionId, rule.id)))),
  )).orderBy(asc(applications.submittedAt)).limit(Math.max(0, dailyLimit() - used));
  if (fresh.length) await tx.insert(aiAssessments).values(fresh.map(({ id }) => ({
    eventId, applicationId: id, ruleVersionId: rule.id, requestedBy: actorId,
  })));
  const total = fresh.length + retried.length;
  if (total) await tx.insert(auditEntries).values({
    eventId, actorId, action: actorId ? "selection.ai.requested" : "selection.ai.automatic", resourceType: "selection_rule", resourceId: rule.id,
  });
  return total;
}

/** The organizer's "try again now". New applications do not need it. */
export async function queueAssessments(actorId: string, eventId: string) {
  if (!scoringEnabled()) throw new DomainError("Yapay zekâ bağlantısı kurulmadı. Sunucuda OPENAI_API_KEY tanımlanmalı.");
  return getDb().transaction(async tx => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.status !== "published" || event.selectionFinalizedAt) throw new DomainError("Seçim kapalı.");
    const total = await enqueue(tx, eventId, actorId);
    if (total === null) throw new DomainError("Önce seçim ölçütlerini yayınla.");
    return total;
  });
}

/** Scores whatever is waiting in one event: new applications, changed criteria and earlier failures. */
export async function scoreEvent(eventId: string) {
  if (!scoringEnabled()) return;
  await getDb().transaction(async tx => {
    const [event] = await tx.select().from(events).where(and(eq(events.id, eventId), eq(events.status, "published"),
      isNull(events.selectionFinalizedAt))).for("update");
    if (event) await enqueue(tx, eventId, null);
  });
  await drainAssessments(eventId);
}

/** Catches everything a restart or an outage interrupted. Submissions call scoreEvent directly and do not wait for this. */
export async function startScoringWorker(signal?: AbortSignal) {
  while (!signal?.aborted) {
    try {
      const open = await getDb().select({ id: events.id }).from(events)
        .where(and(eq(events.status, "published"), isNull(events.selectionFinalizedAt)));
      for (const { id } of open) await scoreEvent(id);
    } catch {
      console.error("Otomatik puanlama taraması tamamlanamadı. Yeniden denenecek.");
    }
    await sleep(60_000);
  }
}

/** Everything that leaves the server for one applicant. Identity, contact details and the PDF are never read here. */
export async function scoringInput(eventId: string, applicationId: string) {
  const db = getDb();
  const [application] = await db.select({ name: applications.fullName, gpa: applications.gpa, category: eventCategories.label })
    .from(applications).innerJoin(eventCategories, eq(eventCategories.id, applications.categoryId))
    .where(and(eq(applications.id, applicationId), eq(applications.eventId, eventId),
      isNotNull(applications.aiConsentAt), inArray(applications.status, [...openStatuses])));
  if (!application) return null;
  const rows = await db.select({ key: formFields.key, value: applicationAnswers.value }).from(applicationAnswers)
    .innerJoin(formFields, eq(formFields.id, applicationAnswers.fieldId))
    .where(and(eq(applicationAnswers.applicationId, applicationId), inArray(formFields.key, ["motivation", "experience", "tools", "github"])));
  const raw = (key: string) => {
    const value = rows.find(row => row.key === key)?.value;
    return typeof value === "string" ? value.trim() : "";
  };
  const address = raw("github");
  const identifiers = [application.name, address ? githubLogin(address) ?? "" : ""];
  const answers: ScoringInput["answers"] = {};
  for (const key of ["motivation", "experience", "tools"] as const) {
    if (raw(key)) answers[key] = maskPersonal(raw(key), identifiers, 3000);
  }
  const repositories = address ? await githubRepositories(address) : null;
  const input: ScoringInput = {
    category: application.category, gpa: application.gpa === null ? null : Number(application.gpa), answers,
    github: !address ? "none" : !repositories ? "unavailable" : repositories.map(row => ({
      name: maskPersonal(row.name, identifiers, 80), description: maskPersonal(row.description ?? "", identifiers, 160),
      language: row.language ?? "", stars: row.stargazers_count, lastPush: row.pushed_at?.slice(0, 7) ?? "",
    })),
  };
  const suspicious = [raw("motivation"), raw("experience"), raw("tools"), ...(repositories ?? []).map(row => row.description ?? "")].some(addressesModel);
  return { input, suspicious };
}

async function assessNext(eventId: string) {
  const db = getDb();
  const lease = new Date(Date.now() + leaseMs);
  const job = await db.transaction(async tx => {
    const [row] = await tx.select().from(aiAssessments).where(and(eq(aiAssessments.eventId, eventId), eq(aiAssessments.state, "queued")))
      .orderBy(asc(aiAssessments.createdAt), asc(aiAssessments.id)).limit(1).for("update", { skipLocked: true });
    if (row) await tx.update(aiAssessments).set({ state: "processing", leaseUntil: lease, attempts: row.attempts + 1 }).where(eq(aiAssessments.id, row.id));
    return row;
  });
  if (!job) return false;
  // A replaced application deletes this row, and a reclaimed job changes the lease. Both make the save below a no-op.
  const mine = and(eq(aiAssessments.id, job.id), eq(aiAssessments.state, "processing"), eq(aiAssessments.leaseUntil, lease));
  try {
    const prepared = await scoringInput(eventId, job.applicationId);
    if (!prepared) {
      await db.delete(aiAssessments).where(mine);
      return true;
    }
    const criteria = (await db.select().from(selectionCriteria).where(eq(selectionCriteria.ruleVersionId, job.ruleVersionId)).orderBy(selectionCriteria.label))
      .map(row => ({ id: row.id, label: row.label, min: Number(row.minScore), max: Number(row.maxScore), weight: Number(row.weight) }));
    const result = await scoreWithOpenAi(prepared.input, criteria);
    const { github } = prepared.input;
    await db.transaction(async tx => {
      const [saved] = await tx.update(aiAssessments).set({
        state: "done", score: result.total.toFixed(4), summary: result.summary, model: scoringModel(), errorCode: null, leaseUntil: null,
        flags: prepared.suspicious || result.instructionAttempt ? ["instruction_attempt"] : [],
        githubState: Array.isArray(github) ? "read" : github, completedAt: new Date(),
      }).where(mine).returning({ id: aiAssessments.id });
      if (!saved) return;
      await tx.insert(aiAssessmentScores).values(result.scores.map(row => ({ ...row, score: row.score.toFixed(4), eventId, assessmentId: saved.id })));
    });
  } catch (error) {
    const code = error instanceof ScoringError ? error.code : "UNAVAILABLE";
    await db.update(aiAssessments).set({ state: "failed", errorCode: code, leaseUntil: null, completedAt: new Date() }).where(mine);
    if (error instanceof ScoringError && error.stopsRun) {
      await db.update(aiAssessments).set({ state: "failed", errorCode: code, completedAt: new Date() })
        .where(and(eq(aiAssessments.eventId, eventId), eq(aiAssessments.state, "queued"), isNull(aiAssessments.leaseUntil)));
      return false;
    }
  }
  return true;
}

// true means new work arrived while the queue was already being processed.
const running = new Map<string, boolean>();

/** Runs after the response is sent. A restart leaves queued rows behind and the next request picks them up. */
export async function drainAssessments(eventId: string) {
  if (running.has(eventId)) {
    running.set(eventId, true);
    return;
  }
  try {
    do {
      running.set(eventId, false);
      await Promise.all(Array.from({ length: 4 }, async () => { while (await assessNext(eventId)); }));
    } while (running.get(eventId));
  } catch {
    console.error("Yapay zekâ puanlama kuyruğu durdu.", eventId);
  } finally {
    running.delete(eventId);
  }
}
