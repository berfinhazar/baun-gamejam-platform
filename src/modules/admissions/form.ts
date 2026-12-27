import { beforeApplicationEnd } from "./window";
import { and, asc, desc, eq, isNull, lte } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { z } from "zod";
import { departments, eventCategories, eventPhases, events, faculties, formFields, formVersions } from "../../db/schema";

export const fieldsInput = z.object({
  eventId: z.uuid(),
  email: z.string().trim().toLowerCase().email().max(254),
  code: z.string().regex(/^[A-Z0-9]{12}$/),
  fullName: z.string().trim().min(3).max(120),
  studentNumber: z.string().trim().regex(/^[0-9]{4,24}$/),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,25}$/),
  departmentId: z.uuid(),
  categoryId: z.uuid(),
  classYear: z.coerce.number().int().min(1).max(20),
});

export async function openForm<Result extends PgQueryResultHKT>(db: PgDatabase<Result>, eventId: string, now = new Date()) {
  const [form] = await db.select({ id: formVersions.id, closesAt: eventPhases.endsAt }).from(formVersions)
    .innerJoin(events, eq(events.id, formVersions.eventId))
    .innerJoin(eventPhases, and(eq(eventPhases.eventId, events.id), eq(eventPhases.kind, "application")))
    .where(and(eq(events.id, eventId), eq(events.status, "published"), isNull(events.selectionFinalizedAt), eq(eventPhases.visible, true),
      lte(eventPhases.startsAt, now), beforeApplicationEnd(now), lte(formVersions.publishedAt, now)))
    .orderBy(desc(formVersions.version)).limit(1);
  if (!form) return null;
  const fields = await db.select().from(formFields).where(eq(formFields.formVersionId, form.id)).orderBy(asc(formFields.position));
  return { ...form, fields };
}

export async function formOptions<Result extends PgQueryResultHKT>(db: PgDatabase<Result>, eventId: string) {
  const [choices, programs] = await Promise.all([
    db.select({ id: eventCategories.id, label: eventCategories.label }).from(eventCategories)
      .where(eq(eventCategories.eventId, eventId)).orderBy(asc(eventCategories.label)),
    db.select({ id: departments.id, program: departments.name, faculty: faculties.name }).from(departments)
      .innerJoin(faculties, eq(faculties.id, departments.facultyId))
      .where(and(eq(departments.active, true), eq(faculties.active, true))).orderBy(asc(faculties.name), asc(departments.name)),
  ]);
  return { choices, programs };
}

export function customAnswer(type: typeof formFields.$inferSelect.fieldType, raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const value = raw.trim();
  if (type === "integer") return z.coerce.number().int().safeParse(value);
  if (type === "decimal") return z.coerce.number().safeParse(value);
  if (type === "url") return z.url({ protocol: /^https?$/ }).max(2048).safeParse(value);
  if (type === "email") return z.email().max(254).safeParse(value);
  if (type === "phone") return z.string().regex(/^\+?[0-9 ()-]{7,25}$/).safeParse(value);
  if (type === "long_text") return z.string().max(6000).safeParse(value);
  if (type === "text") return z.string().max(500).safeParse(value);
  return { success: false } as const;
}
