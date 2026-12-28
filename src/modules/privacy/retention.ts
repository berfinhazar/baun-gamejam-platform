import { and, eq, inArray, like, lt, not, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { aiAssessments, applicationAnswers, applications, auditEntries, candidateReviews, eventPhases, files, outboxMessages, retentionPolicies, storageQuotas, studentIdentities } from "../../db/schema";
import { deletePrivateFile } from "../delivery/storage";

export const retentionCategories = {
  transcripts: { label: "Transkript dosyaları", days: 180, effect: "Dosya depodan kalıcı olarak silinir." },
  applicants: { label: "Başvuru sahibi bilgileri", days: 365, effect: "Ad, e-posta, telefon, form yanıtları, yapay zekâ değerlendirmeleri ve özel notlar silinir. Sayısal istatistikler kalır." },
  messages: { label: "E-posta kuyruğu", days: 90, effect: "Gönderilmiş ve başarısız iletilerin alıcısı ve içeriği silinir." },
} as const;

export type RetentionCategory = keyof typeof retentionCategories;
const day = 86_400_000;

/** Süre etkinliğin son aşamasının bitişinden başlar. İşlem yarıda kalırsa sonraki çalışmada kaldığı yerden sürer. */
export async function applyRetention(now = new Date()) {
  const db = getDb();
  const policies = await db.select({ eventId: retentionPolicies.eventId, category: retentionPolicies.category, days: retentionPolicies.retainDays,
    end: sql<string>`max(${eventPhases.endsAt})` }).from(retentionPolicies)
    .innerJoin(eventPhases, eq(eventPhases.eventId, retentionPolicies.eventId)).groupBy(retentionPolicies.id);
  for (const { eventId, category, days, end } of policies) {
    if (new Date(end).getTime() + days * day > now.getTime()) continue;
    const count = category === "transcripts" ? await dropTranscripts(eventId)
      : category === "applicants" ? await anonymizeApplicants(eventId)
        : category === "messages" ? await clearMessages(eventId, new Date(now.getTime() - days * day)) : 0;
    if (count) await db.insert(auditEntries).values({ eventId, action: `retention.${category}`, resourceType: "event", resourceId: eventId, reason: `${count} kayıt` });
  }
}

async function dropTranscripts(eventId: string) {
  const db = getDb();
  const rows = await db.select().from(files).where(and(eq(files.eventId, eventId), like(files.storageKey, "transcripts/%"))).limit(200);
  for (const file of rows) {
    // Önce dosya silinir. Depo hatasında kayıt değişmez ve iş yeniden denenir.
    await deletePrivateFile(file.storageKey);
    await db.transaction(async (tx) => {
      const [changed] = await tx.update(files).set({ storageKey: `discarded/${file.id}.pdf`, sha256: "0".repeat(64) })
        .where(and(eq(files.id, file.id), eq(files.storageKey, file.storageKey))).returning({ id: files.id });
      if (changed) await tx.update(storageQuotas).set({ usedBytes: sql`greatest(0, ${storageQuotas.usedBytes} - ${file.bytes})` }).where(eq(storageQuotas.eventId, eventId));
    });
  }
  return rows.length;
}

async function anonymizeApplicants(eventId: string) {
  return getDb().transaction(async (tx) => {
    const rows = await tx.update(applications).set({ fullName: "Silinmiş kayıt", phone: "-", deliveryCiphertext: null, aiConsentAt: null,
      email: sql`'silindi-' || ${applications.id} || '@anonim.invalid'` })
      .where(and(eq(applications.eventId, eventId), not(like(applications.email, "silindi-%@anonim.invalid"))))
      .returning({ id: applications.id, studentId: applications.studentId });
    if (!rows.length) return 0;
    const ids = rows.map(({ id }) => id);
    await tx.delete(applicationAnswers).where(inArray(applicationAnswers.applicationId, ids));
    // Yapay zekâ özeti ve alıntıları adayın kendi metninden gelir.
    await tx.delete(aiAssessments).where(inArray(aiAssessments.applicationId, ids));
    await tx.update(candidateReviews).set({ privateNote: null }).where(inArray(candidateReviews.applicationId, ids));
    // Numaranın kendisi silinir. Geri döndürülemeyen anahtarlı özet, önceki ret önceliği için kalır.
    await tx.update(studentIdentities).set({ studentNumberCiphertext: "" }).where(and(inArray(studentIdentities.id, rows.map(({ studentId }) => studentId)),
      sql`not exists (select 1 from ${applications} a where a.student_id = ${studentIdentities.id} and a.email not like 'silindi-%@anonim.invalid')`));
    return rows.length;
  });
}

async function clearMessages(eventId: string, before: Date) {
  const rows = await getDb().update(outboxMessages).set({ recipient: "silindi", payload: {} })
    .where(and(eq(outboxMessages.eventId, eventId), inArray(outboxMessages.state, ["sent", "failed"]), lt(outboxMessages.availableAt, before),
      not(eq(outboxMessages.recipient, "silindi")))).returning({ id: outboxMessages.id });
  return rows.length;
}
