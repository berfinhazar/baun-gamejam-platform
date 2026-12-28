"use server";

import { and, desc, eq, isNotNull } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, creativeFields, creativeInputs, eventRuleVersions, events } from "../../db/schema";
import { fromLocal } from "../events/time";
import { getActor } from "../identity/access";
import { counts, labels, privileges, validators } from "./rules";

export async function creativeAction(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const id = z.uuid().safeParse(form.get("eventId"));
  if (!actor || !id.success) return "Etkinlik bulunamadı.";
  const eventId = id.data;
  const { participant, moderator } = privileges(actor, eventId);
  const configure = form.get("mode") === "configure";
  if (configure ? !moderator : !participant) return "Bu işlem için yetkin yok.";
  const userId = actor.userId;
  const result = await getDb().transaction(async tx => {
    const [event] = await tx.select({ id: events.id }).from(events)
      .where(and(eq(events.id, eventId), eq(events.status, "published"))).for("update");
    if (!event) return "Etkinlik açık değil.";
    const fields = await tx.select().from(creativeFields).where(eq(creativeFields.eventId, eventId));
    if (configure) {
      const [used] = await tx.select({ id: creativeInputs.id }).from(creativeInputs).where(eq(creativeInputs.eventId, eventId)).limit(1);
      const [event] = await tx.select({ timezone: events.timezone }).from(events).where(eq(events.id, eventId));
      const config = counts.safeParse(Object.fromEntries(form));
      const raw = String(form.get("deadline"));
      const deadline = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? fromLocal(raw, event.timezone) : new Date(Number.NaN);
      if (!config.success || !(deadline > new Date())) return "En az bir alan ve ileri bir tarih seç.";
      const [rule] = await tx.select().from(eventRuleVersions)
        .where(and(eq(eventRuleVersions.eventId, eventId), isNotNull(eventRuleVersions.publishedAt)))
        .orderBy(desc(eventRuleVersions.version)).limit(1);
      if (!rule) return "Önce etkinlik kurallarını yayımla.";
      const kinds = Object.keys(labels) as (keyof typeof labels)[];
      const rows = kinds.flatMap(kind => Array.from({ length: config.data[kind] }, (_, i) => ({
        eventId, ruleVersionId: rule.id, kind, deadline, required: true, label: labels[kind] + " " + (i + 1),
      })));
      if (used) {
        // Katılımcı yanıt verdikten sonra alanlar değişmez, yalnızca süre uzatılabilir.
        if (fields.some((field) => field.deadline >= deadline)) return "Yanıt gelmiş alanlarda yalnızca süre uzatılabilir.";
        await tx.update(creativeFields).set({ deadline }).where(eq(creativeFields.eventId, eventId));
        await tx.insert(auditEntries).values({ eventId, actorId: userId, resourceId: eventId, resourceType: "creative", action: "creative.extend" });
        return "Yanıt gelmiş alanlar korundu, süre uzatıldı.";
      }
      await tx.delete(creativeFields).where(eq(creativeFields.eventId, eventId));
      await tx.insert(creativeFields).values(rows.map((row, position) => ({ ...row, position })));
    } else {
      const updates = [];
      for (const field of fields) {
        if (!form.has(field.id)) continue;
        if (field.deadline <= new Date()) return "Düzenleme süresi sona erdi.";
        const raw = form.get(field.id);
        if (!raw) continue;
        const value = validators[field.kind].safeParse(raw);
        if (!value.success) return field.label + " alanını kontrol et.";
        updates.push({ fieldId: field.id, eventId, userId, value: value.data });
      }
      if (!updates.length) return "En az bir alan doldur.";
      for (const row of updates) {
        await tx.insert(creativeInputs).values(row).onConflictDoUpdate({
          target: [creativeInputs.fieldId, creativeInputs.userId], set: { value: row.value, updatedAt: new Date() },
        });
      }
    }
    await tx.insert(auditEntries).values({ eventId, actorId: userId, resourceId: configure ? eventId : userId,
      resourceType: "creative", action: configure ? "creative.configure" : "creative.save" });
    return "Kaydedildi.";
  });
  revalidatePath("/panel/yaratici");
  return result;
}
