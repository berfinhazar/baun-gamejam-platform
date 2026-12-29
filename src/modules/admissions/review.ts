import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gt, lte, or } from "drizzle-orm";
import { getDb } from "../../db/client";
import { aiAssessments, applications, auditEntries, authTokens, eventCategories, eventRoles, eventRuleVersions, events, invitations, outboxMessages, selectionDecisions, studentVerifications, users } from "../../db/schema";
import { seal } from "../delivery/secrets";
import { DomainError, lockOrganizer } from "../events/service";
import { latestRule, rankedCandidates } from "./ranked-list";

type Decision = "accepted" | "waitlisted" | "rejected";

export async function recordEvidence(actorId: string, eventId: string, applicationId: string, verified: boolean, reason: string, transcriptId: string, confirmedGpa?: string) {
  await getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.status !== "published") throw new DomainError("Etkinlik yayında değil.");
    if (event.selectionFinalizedAt) throw new DomainError("Seçim kesinleşti.");
    const [application] = await tx.select().from(applications)
      .where(and(eq(applications.id, applicationId), eq(applications.eventId, eventId))).for("update");
    if (!application || !["submitted", "under_review", "waitlisted"].includes(application.status)) throw new DomainError("Başvuru incelemeye açık değil.");
    if (application.transcriptId !== transcriptId) throw new DomainError("Belge değişti. Sayfayı yenileyip güncel belgeyi incele.");
    if (verified) {
      const grade = confirmedGpa?.trim().replace(",", ".");
      if (!grade || !/^[0-4](?:\.\d{1,4})?$/.test(grade) || Number(grade) > 4) {
        throw new DomainError("Onaylamak için belgedeki GANO değerini 0–4 arasında gir.");
      }
      await tx.update(applications).set({ gpa: grade, updatedAt: new Date() }).where(eq(applications.id, applicationId));
      if (application.gpa === null || Number(application.gpa) !== Number(grade)) {
        // The old suggestion used another average. The background sweep scores the applicant again.
        await tx.delete(aiAssessments).where(eq(aiAssessments.applicationId, applicationId));
        await tx.insert(auditEntries).values({ eventId, actorId, action: "evidence.gpa.corrected",
          resourceType: "transcript", resourceId: transcriptId });
      }
    }
    await tx.insert(studentVerifications).values({
      eventId, applicationId, reviewerId: actorId, evidenceId: application.transcriptId,
      status: verified ? "verified" : "additional_evidence", reason,
    });
    await tx.insert(auditEntries).values({
      eventId, actorId, resourceType: "application", resourceId: applicationId,
      action: verified ? "evidence.verified" : "evidence.requested",
    });
    if (application.status === "submitted") await tx.update(applications).set({ status: "under_review" }).where(eq(applications.id, applicationId));
  });
}

export async function decideApplication(actorId: string, eventId: string, applicationId: string, decision: Decision, reason: string) {
  return getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.selectionFinalizedAt) throw new DomainError("Seçim kesinleşti.");
    await persistDecision(tx, event, actorId, applicationId, decision, reason);
  });
}

/** One organizer approval for several candidates. Either every decision is saved or none is. */
export async function decideApplications(actorId: string, eventId: string, applicationIds: string[], decision: Decision, reason: string) {
  return getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.selectionFinalizedAt) throw new DomainError("Seçim kesinleşti.");
    const rule = await latestRule(tx, eventId);
    const list = await rankedCandidates(tx, event, rule);
    const chosen = list.filter(row => applicationIds.includes(row.id));
    if (!chosen.length || chosen.length !== new Set(applicationIds).size) throw new DomainError("Liste değişti. Sayfayı yenileyip tekrar seç.");
    for (const row of chosen) {
      const ranking = decision === "accepted" && rule && row.rank && row.total !== null
        ? { rank: row.rank, totalScore: row.total.toFixed(4), ruleVersionId: rule.id } : undefined;
      try {
        await persistDecision(tx, event, actorId, row.id, decision, reason, ranking);
      } catch (error) {
        throw error instanceof DomainError ? new DomainError(`${row.name}: ${error.message} Hiçbir karar kaydedilmedi.`) : error;
      }
    }
    return chosen.length;
  });
}

/** Puts a permanently failed acceptance e-mail back in the queue. The decision itself is untouched. */
export async function retryAcceptanceMail(actorId: string, eventId: string, applicationId: string) {
  return getDb().transaction(async (tx) => {
    await lockOrganizer(tx, eventId, actorId);
    const now = new Date();
    const [invitation] = await tx.select({ id: invitations.id }).from(invitations).where(and(eq(invitations.eventId, eventId),
      eq(invitations.applicationId, applicationId), eq(invitations.status, "pending"), gt(invitations.expiresAt, now)));
    if (!invitation) throw new DomainError("Bu adayın açık daveti yok.");
    const [message] = await tx.update(outboxMessages).set({ state: "pending", availableAt: now })
      .where(and(eq(outboxMessages.eventId, eventId), eq(outboxMessages.invitationId, invitation.id), eq(outboxMessages.state, "failed")))
      .returning({ id: outboxMessages.id });
    if (!message) throw new DomainError("Yeniden gönderilecek başarısız e-posta yok.");
    await tx.insert(auditEntries).values({ eventId, actorId, action: "admission.mail.retried", resourceType: "application", resourceId: applicationId });
  });
}

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

// Callers hold the event row lock for the duration of the decision.
export async function persistDecision(
  tx: Transaction, event: typeof events.$inferSelect, actorId: string,
  applicationId: string, decision: Decision, reason: string,
  ranking?: { rank: number; totalScore: string; ruleVersionId: string },
) {
  const eventId = event.id;
  if (event.status !== "published") throw new DomainError("Etkinlik yayında değil.");
  const [application] = await tx.select().from(applications)
    .where(and(eq(applications.id, applicationId), eq(applications.eventId, eventId))).for("update");
  if (!application || ["accepted", "withdrawn", "rejected"].includes(application.status)) throw new DomainError("Başvuru seçim için uygun değil.");
  const now = new Date();

  if (decision === "accepted") {
    const [[verification], [category], [configuration]] = await Promise.all([
      tx.select().from(studentVerifications).where(and(eq(studentVerifications.applicationId, applicationId),
        eq(studentVerifications.evidenceId, application.transcriptId))).orderBy(desc(studentVerifications.reviewedAt), desc(studentVerifications.id)).limit(1),
      tx.select().from(eventCategories).where(eq(eventCategories.id, application.categoryId)).for("update"),
      tx.select().from(eventRuleVersions).where(and(eq(eventRuleVersions.eventId, eventId), lte(eventRuleVersions.publishedAt, now)))
        .orderBy(desc(eventRuleVersions.version)).limit(1),
    ]);
    if (application.gpa === null || verification?.status !== "verified") throw new DomainError("Önce güncel belge üzerinden öğrenciliği doğrula.");
    if (!category || !configuration) throw new DomainError("Kontenjan ve davet ayarlarını yayınla.");
    const [{ total }] = await tx.select({ total: count() }).from(invitations)
      .innerJoin(applications, eq(applications.id, invitations.applicationId))
      .where(and(eq(invitations.eventId, eventId), eq(applications.categoryId, category.id), or(
        eq(invitations.status, "confirmed"), and(eq(invitations.status, "pending"), gt(invitations.expiresAt, now)),
      )));
    if (total >= category.capacity) throw new DomainError("Kategori kontenjanı dolu.");

    await tx.insert(users).values({ name: application.fullName, email: application.email, emailVerified: true }).onConflictDoNothing();
    const [user] = await tx.select({ id: users.id, active: users.active }).from(users).where(eq(users.email, application.email));
    if (!user?.active) throw new DomainError("Bu e-postaya ait hesap etkin değil.");
    const [record] = await tx.insert(selectionDecisions).values({ eventId, applicationId, actorId, status: decision, reason, ...ranking }).returning();
    const expiresAt = new Date(now.getTime() + configuration.inviteHours * 3_600_000);
    const [invitation] = await tx.insert(invitations).values({
      eventId, applicationId, decisionId: record.id, status: "pending", expiresAt, issuedAt: now,
    }).returning();
    await tx.update(applications).set({ status: "accepted", userId: user.id }).where(eq(applications.id, applicationId));
    await tx.insert(eventRoles).values({ eventId, userId: user.id, role: "applicant" }).onConflictDoUpdate({
      target: [eventRoles.eventId, eventRoles.userId, eventRoles.role], set: { revokedAt: null },
    });
    const link = new URL("/panel/davetler", process.env.BETTER_AUTH_URL);
    const { accounts } = await import("../../db/schema");
    const [credential] = await tx.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")));
    let activation = "";
    if (!credential) {
      const token = randomBytes(32).toString("base64url");
      await tx.insert(authTokens).values({
        userId: user.id, purpose: "activate", tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt,
      });
      const url = new URL("/baglanti", process.env.BETTER_AUTH_URL);
      url.searchParams.set("purpose", "activate");
      url.searchParams.set("token", token);
      activation = `1. adım: Hesabının parolasını oluştur.\n${url}\n\n2. adım: `;
    }
    const deadline = expiresAt.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "long", timeStyle: "short" });
    const text = `Merhaba ${application.fullName},\n\nTebrikler! ${event.title} başvurun ${category.label} kategorisinde kabul edildi.\n\n`
      + `${activation}Başvuruda kullandığın e-posta adresi ve parolanla giriş yap, katılımını ${deadline} tarihine kadar onayla.\n${link}\n\nBu tarihe kadar yanıt vermezsen yerin başka bir adaya açılır.`;
    await tx.insert(outboxMessages).values({
      eventId, invitationId: invitation.id, recipient: application.email, state: "pending", kind: "admission.accepted",
      dedupeKey: `invitation:${invitation.id}`,
      payload: { subject: `Kabul edildin: ${event.title}`, ciphertext: seal(text, "outbox") },
    });
  } else {
    const [record] = await tx.insert(selectionDecisions).values({ eventId, applicationId, actorId, status: decision, reason, ...ranking }).returning();
    await tx.update(applications).set({ status: decision }).where(eq(applications.id, applicationId));
    await tx.insert(outboxMessages).values({
      eventId, recipient: application.email, state: "pending", kind: "admission.result", dedupeKey: `decision:${record.id}`,
      payload: { subject: `${event.title} başvuru sonucu`, ciphertext: seal(decision === "waitlisted" ? "Başvurun yedek listesine alındı." : "Başvurun bu dönem kabul edilmedi.", "outbox") },
    });
  }
  await tx.insert(auditEntries).values({ eventId, actorId, resourceId: applicationId, resourceType: "application", action: `admission.${decision}`, reason });
}

export async function respondToInvitation(userId: string, invitationId: string, accepted: boolean) {
  return getDb().transaction(async (tx) => {
    const [scope] = await tx.select({ id: events.id }).from(events)
      .innerJoin(invitations, eq(invitations.eventId, events.id))
      .innerJoin(applications, eq(applications.id, invitations.applicationId))
      .where(and(eq(invitations.id, invitationId), eq(applications.userId, userId), eq(events.status, "published"))).for("update", { of: events });
    if (!scope) throw new DomainError("Davet bulunamadı.");
    const [entry] = await tx.select({ id: invitations.id, eventId: invitations.eventId, applicationId: invitations.applicationId })
      .from(invitations).innerJoin(applications, eq(applications.id, invitations.applicationId))
      .innerJoin(users, eq(users.id, applications.userId))
      .where(and(eq(invitations.id, invitationId), eq(applications.userId, userId), eq(users.active, true)))
      .for("update", { of: invitations });
    if (!entry) throw new DomainError("Davet bulunamadı.");
    const now = new Date();
    const [changed] = await tx.update(invitations).set({ status: accepted ? "confirmed" : "declined", respondedAt: now })
      .where(and(eq(invitations.id, entry.id), eq(invitations.status, "pending"), gt(invitations.expiresAt, now))).returning();
    if (!changed) throw new DomainError("Davet kapanmış veya süresi dolmuş.");
    await tx.insert(auditEntries).values({
      eventId: entry.eventId, actorId: userId, resourceType: "invitation", resourceId: invitationId,
      action: accepted ? "invitation.confirmed" : "invitation.declined",
    });
    if (accepted) {
      await tx.insert(eventRoles).values({ eventId: entry.eventId, userId, role: "participant" }).onConflictDoUpdate({
        target: [eventRoles.eventId, eventRoles.userId, eventRoles.role], set: { revokedAt: null },
      });
    } else {
      await tx.update(applications).set({ status: "withdrawn" }).where(eq(applications.id, entry.applicationId));
    }
  });
}
