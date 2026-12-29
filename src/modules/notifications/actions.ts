"use server";

import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "../../db/client";
import { announcementRoles, announcements, auditEntries, emailTemplates, notifications, reminderRules } from "../../db/schema";
import { eventZone } from "../events/guard";
import { DomainError, lockOrganizer } from "../events/service";
import { localized } from "../events/time";
import { getActor } from "../identity/access";
import { canAccess } from "../identity/policy";
import { publishAnnouncements } from "./jobs";
import { reminderKinds, templates, type TemplateKey } from "./templates";

const roles = z.enum(["organizer", "instructor", "assistant", "juror", "participant", "applicant"]);
const moment = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const flag = z.literal("on").optional().transform(Boolean);

const message = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("announce"), title: z.string().trim().min(1).max(180), body: z.string().trim().min(1).max(6000),
    publishAt: moment, public: flag, emailEnabled: flag, roles: z.array(roles).max(6) }).refine((row) => row.public || row.roles.length),
  z.object({ operation: z.literal("withdraw"), announcementId: z.uuid() }),
  z.object({ operation: z.literal("template"), key: z.enum(Object.keys(templates) as [TemplateKey, ...TemplateKey[]]),
    subject: z.string().trim().min(3).max(200).regex(/^[^\r\n]+$/), body: z.string().trim().min(3).max(6000) }),
  z.object({ operation: z.literal("reminder"), kind: z.enum(Object.keys(reminderKinds) as [keyof typeof reminderKinds, ...(keyof typeof reminderKinds)[]]),
    hoursBefore: z.coerce.number().positive().max(720) }),
  z.object({ operation: z.literal("reminder-toggle"), ruleId: z.uuid(), enabled: z.enum(["true", "false"]).transform((value) => value === "true") }),
]);

export async function communicate(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const scope = z.uuid().safeParse(form.get("eventId"));
  if (!actor || !scope.success || !canAccess(actor, { kind: "event", eventId: scope.data })) return "Bu etkinliği yönetme yetkin yok.";
  const eventId = scope.data;
  const parsed = message.safeParse({ ...localized(form, await eventZone(eventId)), roles: form.getAll("roles") });
  if (!parsed.success) return "Alanları kontrol et. Duyuru için en az bir hedef seç.";
  const input = parsed.data;
  try {
    await getDb().transaction(async (tx) => {
      const event = await lockOrganizer(tx, eventId, actor.userId);
      if (event.status === "archived") throw new DomainError("Arşivdeki etkinlik değiştirilemez.");
      let reason = "";
      if (input.operation === "announce") {
        const [row] = await tx.insert(announcements).values({ eventId, authorId: actor.userId, title: input.title, body: input.body,
          publishAt: input.publishAt, public: input.public, emailEnabled: input.emailEnabled }).returning({ id: announcements.id });
        const targets = [...new Set(input.roles)];
        if (targets.length) await tx.insert(announcementRoles).values(targets.map((role) => ({ eventId, announcementId: row.id, role })));
        reason = input.title;
      } else if (input.operation === "withdraw") {
        // Gönderilmiş duyurunun kaydı silinmez; yalnızca zamanı gelmemiş olan geri çekilir.
        const [row] = await tx.select().from(announcements).where(and(eq(announcements.id, input.announcementId), eq(announcements.eventId, eventId))).for("update");
        if (!row || row.publishAt <= new Date()) throw new DomainError("Yalnızca zamanı gelmemiş duyuru geri çekilebilir.");
        await tx.delete(announcementRoles).where(eq(announcementRoles.announcementId, row.id));
        await tx.delete(announcements).where(eq(announcements.id, row.id));
        reason = row.title;
      } else if (input.operation === "template") {
        const used = [...`${input.subject} ${input.body}`.matchAll(/\{\{([^}]*)\}\}/g)].map(([, name]) => name);
        const unknown = used.find((name) => !(templates[input.key].fields as readonly string[]).includes(name));
        if (unknown !== undefined) throw new DomainError(`{{${unknown}}} bu şablonda kullanılamaz.`);
        const scopeKey = and(eq(emailTemplates.eventId, eventId), eq(emailTemplates.key, input.key));
        const [last] = await tx.select({ version: emailTemplates.version }).from(emailTemplates).where(scopeKey).orderBy(desc(emailTemplates.version)).limit(1);
        await tx.update(emailTemplates).set({ active: false }).where(scopeKey);
        await tx.insert(emailTemplates).values({ eventId, key: input.key, version: (last?.version ?? 0) + 1, subject: input.subject, body: input.body, active: true });
        reason = templates[input.key].label;
      } else if (input.operation === "reminder") {
        await tx.insert(reminderRules).values({ eventId, triggerKind: input.kind, minutesBefore: Math.round(input.hoursBefore * 60) });
        reason = `${reminderKinds[input.kind]} · ${input.hoursBefore} saat önce`;
      } else {
        const [row] = await tx.update(reminderRules).set({ enabled: input.enabled }).where(and(eq(reminderRules.id, input.ruleId), eq(reminderRules.eventId, eventId)))
          .returning({ id: reminderRules.id });
        if (!row) throw new DomainError("Hatırlatma bulunamadı.");
        reason = input.enabled ? "Açıldı" : "Kapatıldı";
      }
      await tx.insert(auditEntries).values({ eventId, actorId: actor.userId, action: `message.${input.operation}`, resourceType: "message", resourceId: eventId, reason });
    });
    if (input.operation === "announce") await publishAnnouncements();
    revalidatePath(`/panel/etkinlikler/${eventId}/duyurular`);
    return "Kayıt tamamlandı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Kayıt tamamlanamadı.";
  }
}

export async function markRead(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const target = z.union([z.literal("all"), z.uuid()]).safeParse(form.get("id"));
  if (!actor || !target.success) return "Bildirim bulunamadı.";
  const now = new Date();
  // Kullanıcı koşulu, başkasının bildiriminin değiştirilmesini engeller.
  await getDb().update(notifications).set({ readAt: now }).where(and(eq(notifications.userId, actor.userId), isNull(notifications.readAt),
    lte(notifications.visibleAt, now), target.data === "all" ? undefined : eq(notifications.id, target.data)));
  revalidatePath("/panel", "layout");
  return "";
}
