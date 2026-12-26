"use server";

import { and, desc, eq, isNotNull } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, creativeFields, creativeInputs, eventRuleVersions, events } from "../../db/schema";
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
      if (fields.length) return "Alanlar zaten tanımlı.";
      const config = counts.safeParse(Object.fromEntries(form));
      const deadline = new Date(String(form.get("deadline")) + ":00+03:00");
      if (!config.success || !(deadline > new Date())) return "En az bir alan ve ileri bir tarih seç.";
      const [rule] = await tx.select().from(eventRuleVersions)
        .where(and(eq(eventRuleVersions.eventId, eventId), isNotNull(eventRuleVersions.publishedAt)))
        .orderBy(desc(eventRuleVersions.version)).limit(1);
      if (!rule) return "Önce etkinlik kurallarını yayımla.";
      const kinds = Object.keys(labels) as (keyof typeof labels)[];
      const rows = kinds.flatMap(kind => Array.from({ length: config.data[kind] }, (_, i) => ({
        eventId, ruleVersionId: rule.id, kind, deadline, required: true, label: labels[kind] + " " + (i + 1),
      })));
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
