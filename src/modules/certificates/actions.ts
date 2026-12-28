"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, certificates, certificateTemplates } from "../../db/schema";
import { getActor } from "../identity/access";
import { DomainError, lockOrganizer } from "../events/service";
import { issueCertificates } from "./service";

const shape = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("template"), eventId: z.uuid(), label: z.string().trim().min(3).max(100),
    kind: z.enum(["participant", "instructor", "assistant", "juror", "award"]), attendance: z.coerce.number().min(0).max(100) }),
  z.object({ operation: z.literal("issue"), eventId: z.uuid(), templateId: z.uuid(), email: z.union([z.literal("").transform(() => undefined), z.email()]) }),
  z.object({ operation: z.literal("revoke"), eventId: z.uuid(), certificateId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
]);

export async function manageCertificate(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const result = shape.safeParse(Object.fromEntries(form));
  if (!actor || !result.success) return "Belge alanlarını kontrol et.";
  const data = result.data;
  try {
    if (data.operation === "issue") {
      const issued = await issueCertificates(actor.userId, data.eventId, data.templateId, data.email);
      revalidatePath(`/panel/etkinlikler/${data.eventId}/belgeler`);
      return `${issued} belge düzenlendi.`;
    }
    await getDb().transaction(async (tx) => {
      await lockOrganizer(tx, data.eventId, actor.userId);
      if (data.operation === "template") {
        const [last] = await tx.select({ version: certificateTemplates.version }).from(certificateTemplates)
          .where(and(eq(certificateTemplates.eventId, data.eventId), eq(certificateTemplates.kind, data.kind)))
          .orderBy(desc(certificateTemplates.version)).limit(1);
        await tx.insert(certificateTemplates).values({ eventId: data.eventId, label: data.label, kind: data.kind,
          version: (last?.version ?? 0) + 1, layout: {}, attendanceMin: data.kind === "participant" ? String(data.attendance) : null });
        await tx.insert(auditEntries).values({ eventId: data.eventId, actorId: actor.userId, action: "certificate.template", resourceType: "certificate", resourceId: data.eventId, reason: data.label });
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
