"use server";

import { randomBytes } from "node:crypto";
import { and, count, desc, eq, isNull, lte, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "../../db/client";
import { attendance, auditEntries, certificates, certificateTemplates, eventRoles, trainingSessions, users } from "../../db/schema";
import { getActor } from "../identity/access";
import { DomainError, lockOrganizer } from "../events/service";

const shape = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("template"), eventId: z.uuid(), label: z.string().trim().min(3).max(100),
    kind: z.enum(["participant", "instructor", "assistant", "juror"]), attendance: z.coerce.number().min(0).max(100) }),
  z.object({ operation: z.literal("issue"), eventId: z.uuid(), templateId: z.uuid(), email: z.email() }),
  z.object({ operation: z.literal("revoke"), eventId: z.uuid(), certificateId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
]);

export async function manageCertificate(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const result = shape.safeParse(Object.fromEntries(form));
  if (!actor || !result.success) return "Belge alanlarını kontrol et.";
  const data = result.data;
  try {
    await getDb().transaction(async (tx) => {
      await lockOrganizer(tx, data.eventId, actor.userId);
      if (data.operation === "template") {
        const [last] = await tx.select({ version: certificateTemplates.version }).from(certificateTemplates)
          .where(and(eq(certificateTemplates.eventId, data.eventId), eq(certificateTemplates.kind, data.kind)))
          .orderBy(desc(certificateTemplates.version)).limit(1);
        await tx.insert(certificateTemplates).values({ eventId: data.eventId, label: data.label, kind: data.kind,
          version: (last?.version ?? 0) + 1, layout: {}, attendanceMin: data.kind === "participant" ? String(data.attendance) : null });
      } else if (data.operation === "issue") {
        const [template] = await tx.select().from(certificateTemplates)
          .where(and(eq(certificateTemplates.id, data.templateId), eq(certificateTemplates.eventId, data.eventId)));
        if (!template || template.kind === "award") throw new DomainError("Şablon bulunamadı.");
        const [user] = await tx.select({ id: users.id, name: users.name }).from(users)
          .innerJoin(eventRoles, eq(eventRoles.userId, users.id)).where(and(eq(users.email, data.email.toLowerCase()),
            eq(users.active, true), eq(eventRoles.eventId, data.eventId), eq(eventRoles.role, template.kind), isNull(eventRoles.revokedAt)));
        if (!user) throw new DomainError("Uygun etkinlik rolüne sahip hesap bulunamadı.");
        if (template.attendanceMin && Number(template.attendanceMin) > 0) {
          const now = new Date();
          const [[{ total }], [{ present }]] = await Promise.all([
            tx.select({ total: count() }).from(trainingSessions).where(and(eq(trainingSessions.eventId, data.eventId), lte(trainingSessions.endsAt, now))),
            tx.select({ present: count() }).from(attendance).innerJoin(trainingSessions, eq(trainingSessions.id, attendance.sessionId))
              .where(and(eq(attendance.eventId, data.eventId), eq(attendance.userId, user.id), lte(trainingSessions.endsAt, now),
                or(eq(attendance.status, "present"), eq(attendance.status, "late")))),
          ]);
          if (!total || present * 100 / total < Number(template.attendanceMin)) throw new DomainError("Devam koşulu karşılanmadı.");
        }
        const [existing] = await tx.select({ id: certificates.id }).from(certificates)
          .where(and(eq(certificates.userId, user.id), eq(certificates.templateId, template.id), isNull(certificates.revokedAt)));
        if (existing) throw new DomainError("Bu şablonla geçerli bir belge zaten var.");
        const [newRecord] = await tx.insert(certificates).values({ eventId: data.eventId, templateId: template.id,
          userId: user.id, displayName: user.name, verificationCode: randomBytes(18).toString("base64url") }).returning();
        await tx.insert(auditEntries).values({ eventId: data.eventId, actorId: actor.userId, action: "certificate.issue", resourceType: "certificate", resourceId: newRecord.id });
      } else {
        const [row] = await tx.update(certificates).set({ revokedAt: new Date(), revokedBy: actor.userId, revocationReason: data.reason })
          .where(and(eq(certificates.id, data.certificateId), eq(certificates.eventId, data.eventId), isNull(certificates.revokedAt))).returning();
        if (!row) throw new DomainError("Geçerli belge bulunamadı.");
        await tx.insert(auditEntries).values({ eventId: data.eventId, actorId: actor.userId, action: "certificate.revoke",
          resourceType: "certificate", resourceId: row.id, reason: data.reason });
      }
    });
    revalidatePath(`/panel/etkinlikler/${data.eventId}/belgeler`);
    return "Belge işlemi kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Belge işlemi kaydedilemedi.";
  }
}
