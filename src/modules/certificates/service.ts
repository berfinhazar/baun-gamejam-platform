import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb } from "../../db/client";
import { auditEntries, awardCategories, awardResults, certificates, certificateTemplates, eventRoles, games, submissionMembers, submissions, jurySelections, users } from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { notify, type Transaction } from "../notifications/service";
import { attendanceSummary } from "../training/attendance";

type Candidate = { userId: string; name: string; awardResultId: string | null };

async function eligible(tx: Transaction, eventId: string, template: typeof certificateTemplates.$inferSelect): Promise<Candidate[]> {
  if (template.kind === "award") {
    // Ödül belgesi, jüriye giden teslim sürümünün kadrosuna verilir. Sonradan ayrılan üye hakkını kaybetmez.
    return tx.selectDistinct({ userId: users.id, name: users.name, awardResultId: awardResults.id }).from(awardResults)
      .innerJoin(awardCategories, eq(awardCategories.id, awardResults.awardId)).innerJoin(games, eq(games.id, awardResults.gameId))
      .innerJoin(jurySelections, eq(jurySelections.gameId, games.id)).innerJoin(submissions, eq(submissions.id, jurySelections.submissionId))
      .innerJoin(submissionMembers, eq(submissionMembers.submissionId, submissions.id)).innerJoin(users, eq(users.id, submissionMembers.userId))
      .where(and(eq(awardResults.eventId, eventId), lte(awardResults.rank, 3), lte(awardCategories.resultsAt, new Date()), isNotNull(awardResults.publishedAt), eq(users.active, true)));
  }
  const people = await tx.selectDistinct({ userId: users.id, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
    .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.role, template.kind), isNull(eventRoles.revokedAt), eq(users.active, true)));
  const minimum = Number(template.attendanceMin ?? 0);
  if (!minimum) return people.map((row) => ({ ...row, awardResultId: null }));
  const passed = new Set((await attendanceSummary(tx, eventId)).filter((row) => row.total && row.attended * 100 / row.total >= minimum).map(({ id }) => id));
  return people.filter(({ userId }) => passed.has(userId)).map((row) => ({ ...row, awardResultId: null }));
}

/** Koşulu sağlayıp belgesi olmayanlara belge verir. Yeniden çalıştırmak ikinci belge üretmez. */
export async function issueCertificates(actorId: string, eventId: string, templateId: string, email?: string) {
  return getDb().transaction(async (tx) => {
    await lockOrganizer(tx, eventId, actorId);
    const [template] = await tx.select().from(certificateTemplates).where(and(eq(certificateTemplates.id, templateId), eq(certificateTemplates.eventId, eventId)));
    if (!template) throw new DomainError("Şablon bulunamadı.");
    let people = await eligible(tx, eventId, template);
    if (email) {
      const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email.toLowerCase()));
      people = people.filter(({ userId }) => userId === user?.id);
    }
    if (!people.length) throw new DomainError(email ? "Hesap bu belgenin rol, devam veya ödül koşulunu sağlamıyor." : "Koşulu sağlayan kişi bulunamadı.");
    const existing = await tx.select({ userId: certificates.userId, awardResultId: certificates.awardResultId }).from(certificates)
      .where(and(eq(certificates.templateId, template.id), isNull(certificates.revokedAt), inArray(certificates.userId, people.map(({ userId }) => userId))));
    const fresh = people.filter((person) => !existing.some((row) => row.userId === person.userId && row.awardResultId === person.awardResultId));
    if (!fresh.length) throw new DomainError("Uygun herkesin geçerli belgesi zaten var.");
    const issued = await tx.insert(certificates).values(fresh.map((person) => ({ eventId, templateId: template.id, userId: person.userId,
      awardResultId: person.awardResultId, displayName: person.name, verificationCode: randomBytes(18).toString("base64url") }))).returning({ id: certificates.id });
    await tx.insert(auditEntries).values(issued.map(({ id }) => ({ eventId, actorId, action: "certificate.issue", resourceType: "certificate", resourceId: id, reason: template.label })));
    await notify(tx, eventId, fresh.map(({ userId }) => userId), "certificate.issued", `Belgen hazır: ${template.label}\nBelgelerim sayfasından indirebilirsin.`);
    return issued.length;
  });
}
