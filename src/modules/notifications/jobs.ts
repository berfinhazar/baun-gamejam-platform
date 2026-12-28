import { setTimeout as sleep } from "node:timers/promises";
import { and, eq, gt, inArray, isNotNull, isNull, lt, lte, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import {
  announcementRoles, announcements, applications, authTokens, awardCategories, eventPhases, events, invitations, jamSettings,
  juryAssignments, juryReviews, juryRubrics, notifications, reminderRules, signInLimits, teamMembers, trainingAssignments, trainingSessions, users,
} from "../../db/schema";
import { applyRetention } from "../privacy/retention";
import { attendanceRatio, attendanceSummary, belowThreshold } from "../training/attendance";
import { membersWithRoles, notify, type Transaction } from "./service";
import { queueMail, renderTemplate, type TemplateKey } from "./templates";

const day = 86_400_000;
type Event = typeof events.$inferSelect;
type Recipient = { userId: string | null; email: string };

/** Aynı işi iki sürecin birden yürütmesini engeller; kilit işlem bitince bırakılır. */
async function exclusive(tx: Transaction, name: string) {
  const result = await tx.execute(sql`select pg_try_advisory_xact_lock(hashtext(${name})) as locked`);
  return (result as unknown as { rows: { locked: boolean }[] }).rows[0].locked;
}

export async function publishAnnouncements(now = new Date()) {
  const db = getDb();
  const due = await db.select({ announcement: announcements, event: events }).from(announcements).innerJoin(events, eq(events.id, announcements.eventId))
    .where(and(eq(events.status, "published"), lte(announcements.publishAt, now), gt(announcements.publishAt, new Date(now.getTime() - 30 * day))));
  for (const { announcement, event } of due) {
    await db.transaction(async (tx) => {
      if (!await exclusive(tx, `announcement:${announcement.id}`)) return;
      const roles = await tx.select({ role: announcementRoles.role }).from(announcementRoles).where(eq(announcementRoles.announcementId, announcement.id));
      const members = await membersWithRoles(tx, event.id, roles.map(({ role }) => role));
      const known = new Set((await tx.select({ id: notifications.userId }).from(notifications).where(eq(notifications.announcementId, announcement.id))).map(({ id }) => id));
      const fresh = members.filter(({ id }) => !known.has(id));
      if (!fresh.length) return;
      await tx.insert(notifications).values(fresh.map(({ id }) => ({ eventId: event.id, userId: id, announcementId: announcement.id,
        kind: "announcement", body: `${announcement.title}\n${announcement.body}`, visibleAt: announcement.publishAt })));
      if (!announcement.emailEnabled) return;
      const message = await renderTemplate(tx, event.id, "announcement", { etkinlik: event.title, baslik: announcement.title, icerik: announcement.body });
      for (const { id, email } of fresh) await queueMail(tx, { eventId: event.id, recipient: email, kind: "announcement", dedupeKey: `announcement:${announcement.id}:${id}`, message });
    });
  }
}

async function remind(tx: Transaction, event: Event, key: TemplateKey, scope: string, at: Date, recipients: Recipient[], values: Record<string, string> = {}) {
  if (!recipients.length) return;
  const tarih = at.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "long", timeStyle: "short" });
  const message = await renderTemplate(tx, event.id, key, { etkinlik: event.title, tarih, ...values });
  const added: string[] = [];
  for (const { userId, email } of recipients) {
    const fresh = await queueMail(tx, { eventId: event.id, recipient: email, kind: key, dedupeKey: `${key}:${scope}:${at.getTime()}:${email}`, message });
    if (fresh && userId) added.push(userId);
  }
  await notify(tx, event.id, added, key, `${message.subject}\n${message.body}`);
}

export async function sendReminders(now = new Date()) {
  const db = getDb();
  const rules = await db.select({ rule: reminderRules, event: events }).from(reminderRules).innerJoin(events, eq(events.id, reminderRules.eventId))
    .where(and(eq(reminderRules.enabled, true), eq(events.status, "published")));
  for (const { rule, event } of rules) {
    await db.transaction(async (tx) => {
      if (!await exclusive(tx, `reminder:${rule.id}`)) return;
      const eventId = event.id;
      const until = new Date(now.getTime() + rule.minutesBefore * 60_000);
      const key = `reminder.${rule.triggerKind}` as TemplateKey;
      if (rule.triggerKind === "application") {
        const [phase] = await tx.select().from(eventPhases).where(and(eq(eventPhases.eventId, eventId), eq(eventPhases.kind, "application"),
          gt(eventPhases.endsAt, now), lte(eventPhases.endsAt, until)));
        if (phase) await remind(tx, event, key, rule.id, phase.endsAt, await tx.select({ userId: applications.userId, email: applications.email }).from(applications)
          .where(and(eq(applications.eventId, eventId), inArray(applications.status, ["submitted", "under_review"]))));
      } else if (rule.triggerKind === "invitation") {
        const rows = await tx.select({ id: invitations.id, at: invitations.expiresAt, userId: applications.userId, email: applications.email }).from(invitations)
          .innerJoin(applications, eq(applications.id, invitations.applicationId))
          .where(and(eq(invitations.eventId, eventId), eq(invitations.status, "pending"), gt(invitations.expiresAt, now), lte(invitations.expiresAt, until)));
        for (const row of rows) await remind(tx, event, key, row.id, row.at, [row], { baglanti: new URL("/panel/davetler", process.env.BETTER_AUTH_URL).toString() });
      } else if (rule.triggerKind === "training") {
        const sessions = await tx.select().from(trainingSessions).where(and(eq(trainingSessions.eventId, eventId), gt(trainingSessions.startsAt, now), lte(trainingSessions.startsAt, until)));
        for (const session of sessions) await remind(tx, event, key, session.id, session.startsAt, await sessionAudience(tx, eventId, session.id), { baslik: session.title, konum: session.location });
      } else if (rule.triggerKind === "submission") {
        const [jam] = await tx.select().from(jamSettings).where(and(eq(jamSettings.eventId, eventId), gt(jamSettings.deadline, now), lte(jamSettings.deadline, until)));
        if (jam) await remind(tx, event, key, rule.id, jam.deadline, await tx.select({ userId: users.id, email: users.email }).from(teamMembers)
          .innerJoin(users, eq(users.id, teamMembers.userId)).where(and(eq(teamMembers.eventId, eventId), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt), eq(users.active, true))));
      } else if (rule.triggerKind === "jury") {
        const rows = await tx.selectDistinct({ award: awardCategories.id, title: awardCategories.name, at: awardCategories.resultsAt, userId: users.id, email: users.email })
          .from(juryAssignments).innerJoin(users, eq(users.id, juryAssignments.jurorId)).innerJoin(juryRubrics, eq(juryRubrics.id, juryAssignments.rubricId))
          .innerJoin(awardCategories, eq(awardCategories.id, juryRubrics.awardId)).leftJoin(juryReviews, eq(juryReviews.assignmentId, juryAssignments.id))
          .where(and(eq(juryAssignments.eventId, eventId), isNull(juryReviews.finalizedAt), eq(users.active, true),
            gt(awardCategories.resultsAt, now), lte(awardCategories.resultsAt, until)));
        for (const row of rows) if (row.at) await remind(tx, event, key, row.award, row.at, [row], { baslik: row.title });
      }
    });
  }
}

async function sessionAudience(tx: Transaction, eventId: string, sessionId: string): Promise<Recipient[]> {
  const [participants, staff] = [await membersWithRoles(tx, eventId, ["participant"]),
    await tx.select({ id: users.id, email: users.email }).from(trainingAssignments).innerJoin(users, eq(users.id, trainingAssignments.instructorId))
      .where(and(eq(trainingAssignments.sessionId, sessionId), eq(users.active, true)))];
  return [...new Map([...participants, ...staff].map(({ id, email }) => [id, { userId: id, email }])).values()];
}

export async function announceTrainingChange(tx: Transaction, event: Event, session: typeof trainingSessions.$inferSelect) {
  await remind(tx, event, "training.changed", `${session.id}:${Date.now()}`, session.startsAt, await sessionAudience(tx, event.id, session.id),
    { baslik: session.title, konum: session.location });
}

export async function warnAbsentees(now = new Date()) {
  const db = getDb();
  const active = await db.selectDistinct({ event: events }).from(events).innerJoin(trainingSessions, eq(trainingSessions.eventId, events.id))
    .where(and(eq(events.status, "published"), lte(trainingSessions.endsAt, now), gt(trainingSessions.endsAt, new Date(now.getTime() - 2 * day))));
  for (const { event } of active) {
    await db.transaction(async (tx) => {
      if (!await exclusive(tx, `attendance:${event.id}`)) return;
      for (const row of (await attendanceSummary(tx, event.id, now)).filter(belowThreshold)) {
        const message = await renderTemplate(tx, event.id, "attendance.warning", { etkinlik: event.title,
          oran: String(attendanceRatio(row)).replace(".", ","), esik: String(row.threshold).replace(".", ",") });
        // Biten her oturumdan sonra en fazla bir uyarı.
        const fresh = await queueMail(tx, { eventId: event.id, recipient: row.email, kind: "attendance.warning", dedupeKey: `attendance:${row.last_session}:${row.id}`, message });
        if (fresh) await notify(tx, event.id, [row.id], "attendance.warning", `${message.subject}\n${message.body}`);
      }
    });
  }
}

async function removeExpired(now = new Date()) {
  const db = getDb();
  await db.delete(signInLimits).where(lt(signInLimits.expiresAt, now));
  await db.delete(authTokens).where(lt(authTokens.expiresAt, new Date(now.getTime() - 30 * day)));
}

/** Dakikada bir çağrılır. Bir işin hatası diğerlerini durdurmaz; her iş yeniden çalıştırılabilir. */
export async function runScheduledJobs() {
  for (const [name, job] of Object.entries({ publishAnnouncements, sendReminders, warnAbsentees, applyRetention, removeExpired })) {
    try { await job(); } catch { console.error(`Zamanlanmış iş tamamlanamadı: ${name}`); }
  }
}

export async function startScheduler(signal?: AbortSignal) {
  while (!signal?.aborted) {
    await runScheduledJobs();
    await sleep(60_000, undefined, { signal, ref: false }).catch(() => {});
  }
}
