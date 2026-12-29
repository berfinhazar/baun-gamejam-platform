import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import type { Principal } from "../../src/modules/identity/policy";
import { testDb } from "./database";

const minute = 60_000;
const suffix = () => randomBytes(4).toString("hex");
export const later = (minutes: number) => new Date(Date.now() + minutes * minute);
type Role = typeof schema.eventRoles.$inferSelect.role;

/** Sunucu eylemlerinin gördüğü kullanıcı. Roller her çağrıda veritabanından yeniden okunur. */
let signedIn: string | null = null;
export function signIn(userId: string | null) { signedIn = userId; }
export async function currentActor(): Promise<(Principal & { name: string; email: string; id: string }) | null> {
  if (!signedIn) return null;
  const db = testDb();
  const [user] = await db.select().from(schema.users).where(and(eq(schema.users.id, signedIn), eq(schema.users.active, true)));
  const roles = await db.select({ eventId: schema.eventRoles.eventId, role: schema.eventRoles.role }).from(schema.eventRoles)
    .where(and(eq(schema.eventRoles.userId, signedIn), isNull(schema.eventRoles.revokedAt)));
  return user ? { id: user.id, userId: user.id, name: user.name, email: user.email, systemAdmin: false, roles } : null;
}

export function form(values: Record<string, string | File>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

export async function person(name = "Kurgu Kişi") {
  const [user] = await testDb().insert(schema.users).values({ name, email: `${suffix()}@example.test`, emailVerified: true }).returning();
  return user;
}

export async function world({ capacity = 4, year = 2026 } = {}) {
  const db = testDb();
  const organizer = await person("Kurgu Organizatör");
  const [event] = await db.insert(schema.events).values({ slug: `e-${suffix()}`, title: "Kurgu Etkinlik", year, description: "Kurgu", location: "Demo",
    contactEmail: "bilgi@example.test", rules: "", timezone: "Europe/Istanbul", status: "published" }).returning();
  const eventId = event.id;
  const grant = async (userId: string, role: Role) => { await db.insert(schema.eventRoles).values({ eventId, userId, role }).onConflictDoNothing(); };
  await grant(organizer.id, "organizer");
  const [programmer, designer] = await db.insert(schema.eventCategories).values([
    { eventId, code: "programmer", label: "Programcı", capacity }, { eventId, code: "designer", label: "Tasarımcı", capacity }]).returning();
  const [rule] = await db.insert(schema.eventRuleVersions).values({ eventId, version: 1, attendanceThreshold: "70", inviteHours: 48, publishedAt: later(-10) }).returning();
  const [formVersion] = await db.insert(schema.formVersions).values({ eventId, version: 1, publishedAt: later(-10) }).returning();
  await db.insert(schema.eventPhases).values({ eventId, kind: "application", startsAt: later(-60), endsAt: later(600), visible: true });
  await db.insert(schema.storageQuotas).values({ eventId, maxBytes: 100_000_000n, usedBytes: 0n });
  const [faculty] = await db.insert(schema.faculties).values({ code: suffix(), name: `Kurgu Fakülte ${suffix()}` }).returning();
  const [department] = await db.insert(schema.departments).values({ facultyId: faculty.id, code: suffix(), name: "Kurgu Bölüm" }).returning();

  async function student() {
    const [row] = await db.insert(schema.studentIdentities).values({ studentNumberHash: suffix() + suffix(), studentNumberCiphertext: "kurgu" }).returning();
    return row;
  }
  async function applicant({ category = programmer, studentId, status = "under_review" as typeof schema.applications.$inferInsert.status, confirmed = false } = {} as {
    category?: typeof programmer; studentId?: string; status?: typeof schema.applications.$inferInsert.status; confirmed?: boolean;
  }) {
    const user = await person("Kurgu Aday");
    const [file] = await db.insert(schema.files).values({ eventId, storageKey: `transcripts/${eventId}/${suffix()}.pdf`, originalName: "transkript.pdf",
      mimeType: "application/pdf", bytes: 10n, sha256: "0".repeat(64), access: "private", scanState: "clean" }).returning();
    const [application] = await db.insert(schema.applications).values({ eventId, formVersionId: formVersion.id, categoryId: category.id, studentId: studentId ?? (await student()).id,
      userId: user.id, email: user.email, fullName: user.name, phone: "0000000000", departmentId: department.id, classYear: 2, gpa: "3", transcriptId: file.id,
      emailVerifiedAt: later(-5), status: confirmed ? "accepted" : status }).returning();
    await db.insert(schema.studentVerifications).values({ eventId, applicationId: application.id, reviewerId: organizer.id, evidenceId: file.id, status: "verified", reason: "Kurgu" });
    if (confirmed) {
      const [decision] = await db.insert(schema.selectionDecisions).values({ eventId, applicationId: application.id, actorId: organizer.id, status: "accepted", reason: "Kurgu" }).returning();
      await db.insert(schema.invitations).values({ eventId, applicationId: application.id, decisionId: decision.id, status: "confirmed", expiresAt: later(600), issuedAt: later(-5) });
      await grant(user.id, "participant");
    }
    return { user, application, file };
  }
  async function session(startsIn: number, endsIn: number) {
    const [row] = await db.insert(schema.trainingSessions).values({ eventId, title: "Kurgu Eğitim", description: "", location: "Demo",
      startsAt: later(startsIn), endsAt: later(endsIn), plannedMinutes: endsIn - startsIn }).returning();
    return row;
  }
  async function team(members: string[] = [], name = "Kurgu Takım") {
    const [version] = await db.insert(schema.eventRuleVersions).values({ eventId, version: Math.floor(Math.random() * 1e9) + 2, attendanceThreshold: "70", inviteHours: 48 }).returning();
    const [rules] = await db.insert(schema.teamRules).values({ eventId, ruleVersionId: version.id, teamCount: 1, teamSize: 1 }).returning();
    const [generation] = await db.insert(schema.teamGenerations).values({ eventId, teamRuleId: rules.id, actorId: organizer.id, randomSeed: "0", state: "published" }).returning();
    const [row] = await db.insert(schema.teams).values({ eventId, generationId: generation.id, name, slug: suffix() }).returning();
    for (const userId of members) await db.insert(schema.teamMembers).values({ eventId, teamId: row.id, userId, categoryId: programmer.id, joinedAt: later(-5) });
    return row;
  }
  async function game(teamId: string, authorId: string, published = false) {
    const [entry] = await db.insert(schema.games).values({ eventId, teamId, slug: suffix(), title: "Kurgu Oyun" }).returning();
    const [submission] = await db.insert(schema.submissions).values({ eventId, gameId: entry.id, authorId, version: 1, title: "Kurgu Oyun", description: "Kurgu",
      genre: "Bulmaca", engine: "Unity", instructions: "Oyna", githubUrl: "https://github.com/example/example" }).returning();
    const [selection] = await db.insert(schema.jurySelections).values({ eventId, gameId: entry.id, submissionId: submission.id, selectedBy: organizer.id }).returning();
    if (published) await db.insert(schema.gamePublications).values({ eventId, gameId: entry.id, submissionId: submission.id, approvedBy: organizer.id, publishedAt: later(-1) });
    return { game: entry, submission, selection };
  }
  const audit = () => db.select().from(schema.auditEntries).where(eq(schema.auditEntries.eventId, eventId));
  return { event, eventId, organizer, programmer, designer, rule, department, grant, student, applicant, session, team, game, audit };
}
