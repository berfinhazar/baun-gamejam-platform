import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull, lte, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import {
  applications, attendance, attendanceChanges, attendanceWindows, auditEntries, awardCategories, budgets,
  budgetCategories, budgetEntries, eventCategories, eventRoles, eventRuleVersions, invitations, jamDeadlineChanges,
  jamSettings, sponsors, teamCategoryRules, teamGenerations, teamMembers, teamRules, teams, trainingSessions, users, events,
} from "../../db/schema";
import { money, plainMoney } from "../events/money";
import { DomainError, lockOrganizer } from "../events/service";
import { announceTrainingChange } from "../notifications/jobs";
import { authSettings } from "../identity/auth";
import { recordFile, type StoredFile } from "../delivery/files";
import { notify } from "../notifications/service";

const label = z.string().trim().min(1).max(180);
const moment = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const currency = z.string().regex(/^[A-Z]{3}$/);
const character = z.string().trim().max(6000);

export const operations = z.discriminatedUnion("task", [
  z.object({ task: z.literal("training"), sessionId: z.uuid().optional(), title: label, description: character, location: label, startsAt: moment, endsAt: moment }),
  z.object({ task: z.literal("jam"), theme: label, rules: character, revealAt: moment, deadline: moment, reason: z.string().trim().max(1000) }),
  z.object({ task: z.literal("sponsor"), name: label, category: label, cashMinor: money, currency, inKindDescription: character,
    url: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)]).default("") }),
  z.object({ task: z.literal("budget"), plannedMinor: money, currency }),
  z.object({ task: z.literal("entry"), label, description: label, direction: z.enum(["income", "expense"]), amountMinor: money, bookedAt: moment }),
  z.object({ task: z.literal("award"), name: label, publicVoteStartsAt: moment, publicVoteEndsAt: moment, resultsAt: moment }),
  z.object({ task: z.literal("attendance-window"), sessionId: z.uuid(), minutes: z.coerce.number().int().positive().max(180) }),
  z.object({ task: z.literal("attendance-manual"), sessionId: z.uuid(), email: z.email(), status: z.enum(["present", "late", "excused", "absent"]), reason: label }),
  z.object({ task: z.literal("role"), email: z.email(), role: z.enum(["organizer", "instructor", "assistant", "juror", "participant", "applicant"]), operation: z.enum(["grant", "revoke"]) }),
]);

/** `logo`, sponsor kaydında aynı işlem içinde dosya satırını oluşturur. */
export async function runOperation(actorId: string, eventId: string, input: z.infer<typeof operations>, logo?: StoredFile) {
  await getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.status === "archived") throw new DomainError("Arşivdeki etkinlik değiştirilemez.");
    const record = (action: string, resourceType: string, resourceId?: string, reason?: string) =>
      tx.insert(auditEntries).values({ eventId, actorId, action, resourceType, resourceId, reason: reason?.slice(0, 1000) });
    if (input.task === "training") {
      const { title, description, location, startsAt, endsAt } = input;
      const plannedMinutes = Math.ceil((endsAt.getTime() - startsAt.getTime()) / 60_000);
      if (plannedMinutes < 1) throw new DomainError("Bitiş başlangıçtan sonra olmalıdır.");
      const values = { title, description, location, startsAt, endsAt, plannedMinutes };
      if (!input.sessionId) {
        const [session] = await tx.insert(trainingSessions).values({ eventId, ...values }).returning({ id: trainingSessions.id });
        await record("training.create", "training_session", session.id, title);
        return;
      }
      const [current] = await tx.select().from(trainingSessions)
        .where(and(eq(trainingSessions.id, input.sessionId), eq(trainingSessions.eventId, eventId)));
      if (!current) throw new DomainError("Eğitim bu etkinliğe ait değil.");
      if (current.endsAt <= new Date()) throw new DomainError("Tamamlanan eğitimin programı değiştirilemez.");
      const [session] = await tx.update(trainingSessions).set(values).where(eq(trainingSessions.id, current.id)).returning();
      await record("training.update", "training_session", session.id, title);
      if (event.status === "published" && (current.location !== location || current.startsAt.getTime() !== startsAt.getTime() || current.endsAt.getTime() !== endsAt.getTime())) {
        await announceTrainingChange(tx, event, session);
      }
    } else if (input.task === "jam") {
      const { theme, revealAt, deadline, rules, reason } = input;
      if (deadline <= revealAt) throw new DomainError("Teslim süresi tema açıklamasından sonra olmalıdır.");
      const [current] = await tx.select().from(jamSettings).where(eq(jamSettings.eventId, eventId)).for("update");
      if (!current) await tx.insert(jamSettings).values({ eventId, theme, revealAt, deadline, rules });
      else if (current.revealAt > new Date()) await tx.update(jamSettings).set({ theme, revealAt, deadline, rules }).where(eq(jamSettings.id, current.id));
      else {
        if (deadline <= current.deadline || !reason || theme !== current.theme || revealAt.getTime() !== current.revealAt.getTime()) {
          throw new DomainError("Tema açıldı. Yalnızca gerekçeli süre uzatımı yapılabilir.");
        }
        await tx.insert(jamDeadlineChanges).values({
          eventId, jamId: current.id, actorId, previousDeadline: current.deadline, newDeadline: deadline, reason,
        });
        await tx.update(jamSettings).set({ deadline }).where(eq(jamSettings.id, current.id));
      }
      await record(current && current.revealAt <= new Date() ? "jam.extend" : "jam.save", "jam", eventId, reason);
    } else if (input.task === "sponsor") {
      const { name, category, cashMinor, currency: denomination, inKindDescription } = input;
      const values = { category, cashMinor, currency: denomination, inKindDescription, url: input.url || null,
        ...(logo ? { logoId: await recordFile(tx, logo, eventId, actorId, "public") } : {}) };
      const [sponsor] = await tx.insert(sponsors).values({ eventId, name, ...values })
        .onConflictDoUpdate({ target: [sponsors.eventId, sponsors.name], set: values }).returning({ id: sponsors.id });
      await record("sponsor.save", "sponsor", sponsor.id, name);
    } else if (input.task === "budget") {
      const [current] = await tx.select().from(budgets).where(eq(budgets.eventId, eventId));
      if (current && current.currency !== input.currency) throw new DomainError("Oluşturulan bütçenin para birimi değiştirilemez.");
      await tx.insert(budgets).values({ eventId, currency: input.currency, plannedMinor: input.plannedMinor })
        .onConflictDoUpdate({ target: budgets.eventId, set: { plannedMinor: input.plannedMinor } });
      await record("budget.save", "budget", eventId, `${plainMoney(input.plannedMinor)} ${input.currency}`);
    } else if (input.task === "entry") {
      const [budget] = await tx.select().from(budgets).where(eq(budgets.eventId, eventId));
      if (!budget) throw new DomainError("Önce bütçeyi oluştur.");
      const [category] = await tx.insert(budgetCategories).values({ eventId, budgetId: budget.id, label: input.label, direction: input.direction })
        .onConflictDoUpdate({ target: [budgetCategories.budgetId, budgetCategories.direction, budgetCategories.label], set: { label: input.label } }).returning();
      const [entry] = await tx.insert(budgetEntries).values({ eventId, categoryId: category.id, description: input.description,
        amountMinor: input.amountMinor, bookedAt: input.bookedAt }).returning({ id: budgetEntries.id });
      await record("budget.entry", "budget_entry", entry.id, `${input.direction === "income" ? "Gelir" : "Gider"} · ${plainMoney(input.amountMinor)} ${budget.currency} · ${input.description}`);
    } else if (input.task === "award") {
      if (input.publicVoteEndsAt <= input.publicVoteStartsAt || input.resultsAt < input.publicVoteEndsAt) throw new DomainError("Oylama tarihleri sıralı olmalıdır.");
      const { name, publicVoteStartsAt, publicVoteEndsAt, resultsAt } = input;
      await tx.insert(awardCategories).values({ eventId, name, publicVoteStartsAt, publicVoteEndsAt, resultsAt, kind: "public_vote", tieBreakRule: "shared_rank" });
      await record("award.create", "award", eventId, name);
    } else if (input.task === "role") {
      const [user] = await tx.select({ id: users.id }).from(users).where(and(eq(users.email, input.email.toLowerCase()), eq(users.active, true)));
      if (!user || (user.id === actorId && input.role === "organizer" && input.operation === "revoke")) throw new DomainError("Hesap bulunamadı veya rol kaldırılamaz.");
      const now = new Date();
      if (input.operation === "grant") {
        await tx.insert(eventRoles).values({ eventId, userId: user.id, role: input.role }).onConflictDoUpdate({
          target: [eventRoles.eventId, eventRoles.userId, eventRoles.role], set: { revokedAt: null },
        });
      } else {
        await tx.update(eventRoles).set({ revokedAt: now }).where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, user.id), eq(eventRoles.role, input.role)));
        if (input.role === "participant") await tx.update(teamMembers).set({ leftAt: now }).where(and(
          eq(teamMembers.eventId, eventId), eq(teamMembers.userId, user.id), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));
      }
      await record(`role.${input.operation}`, "user", user.id, input.role);
    } else {
      const [session] = await tx.select().from(trainingSessions).where(and(eq(trainingSessions.eventId, eventId), eq(trainingSessions.id, input.sessionId)));
      if (!session) throw new DomainError("Oturum bulunamadı.");
      const now = new Date();
      if (input.task === "attendance-window") {
        if (session.endsAt <= now) throw new DomainError("Eğitim sona erdi.");
        await tx.update(attendanceWindows).set({ revokedAt: now }).where(and(eq(attendanceWindows.sessionId, session.id), isNull(attendanceWindows.revokedAt)));
        await tx.insert(attendanceWindows).values({
          eventId, sessionId: session.id, openedBy: actorId, opensAt: now,
          expiresAt: new Date(Math.min(session.endsAt.getTime(), now.getTime() + input.minutes * 60_000)),
        });
        await record("attendance.open", "training_session", session.id, `${input.minutes} dk`);
      } else {
        const [student] = await tx.select({ id: users.id }).from(users).innerJoin(eventRoles, eq(eventRoles.userId, users.id))
          .where(and(eq(users.email, input.email.toLowerCase()), eq(eventRoles.eventId, eventId), eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt)));
        if (!student) throw new DomainError("Katılımcı bulunamadı.");
        const [current] = await tx.select().from(attendance).where(and(eq(attendance.sessionId, session.id), eq(attendance.userId, student.id))).for("update");
        const [saved] = await tx.insert(attendance).values({ eventId, sessionId: session.id, userId: student.id, status: input.status, source: "manual" })
          .onConflictDoUpdate({ target: [attendance.sessionId, attendance.userId], set: { status: input.status, recordedAt: now, source: "manual", windowId: null } }).returning();
        await tx.insert(attendanceChanges).values({
          eventId, attendanceId: saved.id, actorId, previousStatus: current?.status ?? "unrecorded",
          newStatus: input.status, reason: input.reason,
        });
        await record("attendance.correct", "attendance", saved.id, input.reason);
      }
    }
  });
}

export function attendanceUrl(windowId: string) {
  const { origin, secret } = authSettings();
  const url = new URL("/yoklama", origin);
  url.searchParams.set("window", windowId);
  url.searchParams.set("signature", createHmac("sha256", secret).update(`attendance:${windowId}`).digest("hex"));
  return url;
}

export async function checkIn(actorId: string, windowId: string, signature: string) {
  const expected = attendanceUrl(windowId).searchParams.get("signature") ?? "";
  if (!/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    throw new DomainError("Yoklama bağlantısı geçersiz.");
  }
  await getDb().transaction(async (tx) => {
    const now = new Date();
    const [window] = await tx.select().from(attendanceWindows).innerJoin(events, eq(events.id, attendanceWindows.eventId))
      .innerJoin(trainingSessions, eq(trainingSessions.id, attendanceWindows.sessionId))
      .where(and(eq(attendanceWindows.id, windowId), eq(events.status, "published"), lte(trainingSessions.startsAt, now),
        lte(attendanceWindows.opensAt, now), gt(attendanceWindows.expiresAt, now), isNull(attendanceWindows.revokedAt)))
      .for("update", { of: attendanceWindows });
    if (!window) throw new DomainError("Yoklama süresi açık değil.");
    const record = window.attendance_windows;
    const [role] = await tx.select({ id: eventRoles.id }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId)).where(and(
      eq(eventRoles.eventId, record.eventId), eq(eventRoles.userId, actorId), eq(eventRoles.role, "participant"),
      isNull(eventRoles.revokedAt), eq(users.active, true)));
    if (!role) throw new DomainError("Bu etkinlikte katılımcı değilsin.");
    const [inserted] = await tx.insert(attendance).values({
      eventId: record.eventId, sessionId: record.sessionId, windowId, userId: actorId, status: "present", source: "qr",
    }).onConflictDoNothing().returning();
    if (!inserted) throw new DomainError("Bu eğitim için yoklama kaydın zaten var.");
  });
}

export function allocateTeams<T extends { categoryId: string }>(
  pool: readonly T[], teamCount: number, categories: readonly { categoryId: string; quantity: number }[],
): T[][] {
  const groups: T[][] = Array.from({ length: teamCount }, () => []);
  for (const requirement of categories) {
    const eligible = pool.filter(({ categoryId }) => categoryId === requirement.categoryId);
    if (eligible.length < requirement.quantity * teamCount) throw new DomainError("Kategori dağılımı için yeterli katılımcı yok.");
    for (let index = eligible.length - 1; index > 0; index--) {
      const random = randomInt(index + 1);
      [eligible[index], eligible[random]] = [eligible[random], eligible[index]];
    }
    groups.forEach((group, index) => group.push(...eligible.slice(index * requirement.quantity, (index + 1) * requirement.quantity)));
  }
  return groups;
}

export async function generateTeams(actorId: string, eventId: string, teamCount: number, requirements: { categoryId: string; quantity: number }[]) {
  await getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.status !== "published") throw new DomainError("Etkinlik yayında olmalıdır.");
    const available = await tx.select({ id: eventCategories.id }).from(eventCategories).where(eq(eventCategories.eventId, eventId));
    if (requirements.some(({ categoryId }) => !available.some(({ id }) => id === categoryId))) throw new DomainError("Kategori etkinliğe ait değil.");
    const pool = await tx.select({ userId: eventRoles.userId, categoryId: applications.categoryId }).from(eventRoles)
      .innerJoin(applications, and(eq(applications.userId, eventRoles.userId), eq(applications.eventId, eventRoles.eventId)))
      .innerJoin(invitations, eq(invitations.applicationId, applications.id)).innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt), eq(invitations.status, "confirmed"), eq(users.active, true)));
    const groups = allocateTeams(pool, teamCount, requirements);
    const [config] = await tx.select().from(eventRuleVersions).where(eq(eventRuleVersions.eventId, eventId)).orderBy(desc(eventRuleVersions.version)).limit(1);
    if (!config) throw new DomainError("Önce etkinlik ayarlarını kaydet.");
    const [configuration] = await tx.insert(eventRuleVersions).values({
      eventId, version: config.version + 1, attendanceThreshold: config.attendanceThreshold,
      inviteHours: config.inviteHours,
    }).returning();
    const [rules] = await tx.insert(teamRules).values({ eventId, ruleVersionId: configuration.id, teamCount, teamSize: groups[0].length }).returning();
    await tx.insert(teamCategoryRules).values(requirements.map(({ categoryId, quantity }) => ({ eventId, teamRuleId: rules.id, categoryId, perTeam: quantity })));
    await tx.update(teamGenerations).set({ state: "superseded" }).where(and(eq(teamGenerations.eventId, eventId), eq(teamGenerations.state, "preview")));
    const [generation] = await tx.insert(teamGenerations).values({ eventId, teamRuleId: rules.id, actorId, state: "preview", randomSeed: randomBytes(16).toString("hex") }).returning();
    for (const [index, group] of groups.entries()) {
      const [team] = await tx.insert(teams).values({ eventId, generationId: generation.id, name: `Takım ${index + 1}`, slug: `takim-${index + 1}` }).returning();
      await tx.insert(teamMembers).values(group.map((member) => ({ ...member, eventId, teamId: team.id })));
    }
    await tx.insert(auditEntries).values({ eventId, actorId, action: "team.preview", resourceType: "team_generation", resourceId: generation.id, reason: `${teamCount} takım` });
  });
}

export async function publishTeams(actorId: string, eventId: string, generationId: string) {
  await getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.status !== "published") throw new DomainError("Etkinlik yayında olmalıdır.");
    const [generation] = await tx.update(teamGenerations).set({ state: "published" }).where(and(
      eq(teamGenerations.id, generationId), eq(teamGenerations.eventId, eventId), eq(teamGenerations.state, "preview"),
    )).returning();
    if (!generation) throw new DomainError("Ön izleme artık geçerli değil.");
    const rows = await tx.select({ id: teamMembers.id, userId: teamMembers.userId, active: users.active, role: eventRoles.id }).from(teamMembers)
      .innerJoin(teams, eq(teams.id, teamMembers.teamId)).innerJoin(users, eq(users.id, teamMembers.userId))
      .leftJoin(eventRoles, and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, teamMembers.userId), eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt)))
      .where(eq(teams.generationId, generationId));
    if (!rows.length || rows.some(({ active, role }) => !active || !role)) throw new DomainError("Katılımcı listesi değişti. Takımları yeniden oluştur.");
    const now = new Date();
    await tx.update(teamMembers).set({ leftAt: now }).where(and(eq(teamMembers.eventId, eventId), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));
    await tx.update(teamGenerations).set({ state: "superseded" }).where(and(eq(teamGenerations.eventId, eventId), ne(teamGenerations.id, generationId), eq(teamGenerations.state, "published")));
    for (const row of rows) await tx.update(teamMembers).set({ joinedAt: now }).where(eq(teamMembers.id, row.id));
    await tx.insert(auditEntries).values({ eventId, actorId, action: "team.publish", resourceType: "team_generation", resourceId: generationId });
    await notify(tx, eventId, rows.map(({ userId }) => userId), "team.published", `${event.title} takımları açıklandı\nTakım çalışma alanın panelde açıldı.`);
  });
}
