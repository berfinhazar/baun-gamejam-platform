import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import {
  archivePublications, auditEntries, awardCategories, awardResults, gamePublications, games, submissions, eventCategories, eventPhases, eventRoles, eventRuleVersions,
  events, eventThemePublications, formFields, formVersions, jamSettings, sponsors, systemRoles,
  themeVersions, trainingSessions, users, storageQuotas,
} from "../../db/schema";
import { parsePalette } from "../../theme/tokens";

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export class DomainError extends Error {}

export async function lockOrganizer(tx: Transaction, eventId: string, userId: string) {
  const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
  const [role] = await tx.select({ id: eventRoles.id }).from(eventRoles)
    .innerJoin(users, eq(users.id, eventRoles.userId)).where(and(eq(eventRoles.eventId, eventId),
      eq(eventRoles.userId, userId), eq(eventRoles.role, "organizer"), isNull(eventRoles.revokedAt), eq(users.active, true)));
  if (!event || !role) throw new DomainError("Etkinliği yönetme yetkin yok.");
  return event;
}

const fields = z.array(z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,48}$/), label: z.string().min(1).max(120),
  fieldType: z.enum(["text", "long_text", "email", "phone", "integer", "decimal", "url", "choice", "file"]),
  required: z.boolean(),
})).max(50).refine((items) => new Set(items.map((item) => item.key)).size === items.length);

const baseFields = [
  { key: "full_name", label: "Ad soyad", fieldType: "text" },
  { key: "student_number", label: "Öğrenci numarası", fieldType: "text" },
  { key: "phone", label: "Telefon", fieldType: "phone" },
  { key: "email", label: "Üniversite e-postası", fieldType: "email" },
  { key: "department", label: "Fakülte ve bölüm", fieldType: "choice" },
  { key: "class_year", label: "Sınıf", fieldType: "integer" },
  { key: "gpa", label: "Genel not ortalaması", fieldType: "decimal" },
  { key: "category", label: "Kategori", fieldType: "choice" },
  { key: "transcript", label: "Transkript (PDF)", fieldType: "file" },
] as const;
export const baseApplicationKeys = new Set<string>([...baseFields.map(({ key }) => key), "faculty"]);

const config = z.object({
  title: z.string().trim().min(1).max(160),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  year: z.coerce.number().int().min(2000).max(9999),
  description: z.string().trim().min(1).max(6000),
  location: z.string().trim().min(1).max(180),
  contactEmail: z.email().max(254),
  rules: z.string().max(12000),
  timezone: z.string().refine((value) => {
    try { new Intl.DateTimeFormat("tr", { timeZone: value }); return true; } catch { return false; }
  }),
});

export const eventInput = config.extend({
  phases: z.array(z.object({
    kind: z.enum(["application", "training", "jam", "results"]),
    startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
    endsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
    visible: z.boolean(),
  }).refine((phase) => phase.endsAt > phase.startsAt)).max(4).refine((list) => new Set(list.map(({ kind }) => kind)).size === list.length),
  categories: z.array(z.object({
    code: z.string().regex(/^[a-z][a-z0-9_-]{0,30}$/),
    label: z.string().min(1).max(80),
    capacity: z.number().int().min(0).max(10_000),
  })).min(1).max(30).refine((list) => new Set(list.map(({ code }) => code)).size === list.length),
  customFields: fields.refine((list) => list.every(({ key, fieldType }) =>
    !baseApplicationKeys.has(key) && !["choice", "file"].includes(fieldType))),
  attendanceThreshold: z.coerce.number().min(0).max(100),
  inviteHours: z.coerce.number().int().positive().max(8760),
  quotaMb: z.coerce.number().int().positive().max(1_000_000),
  fontKey: z.enum(["space-grotesk", "inter"]),
  palette: z.unknown().refine((value) => parsePalette(value) !== null),
  publish: z.boolean(),
}).refine(({ phases, publish }) => !publish || phases.some(({ kind, visible }) => kind === "application" && visible));

export async function saveEvent(userId: string, input: z.infer<typeof eventInput>, eventId?: string) {
  return getDb().transaction(async (tx) => {
    const { phases, categories, customFields, inviteHours, attendanceThreshold, fontKey, palette, publish, quotaMb, ...metadata } = input;
    const now = new Date();
    let selectionLocked = false;
    if (eventId) {
      const event = await lockOrganizer(tx, eventId, userId);
      if (event.status === "archived") throw new DomainError("Arşivlenmiş etkinlik düzenlenemez.");
      selectionLocked = Boolean(event.selectionFinalizedAt);
      if (selectionLocked) {
        const existing = await tx.select().from(eventCategories).where(eq(eventCategories.eventId, eventId));
        const [latestForm] = await tx.select().from(formVersions).where(eq(formVersions.eventId, eventId))
          .orderBy(desc(formVersions.version)).limit(1);
        const extras = latestForm ? (await tx.select().from(formFields).where(eq(formFields.formVersionId, latestForm.id))
          .orderBy(formFields.position)).filter(field => !baseApplicationKeys.has(field.key)) : [];
        if (existing.length !== categories.length || categories.some(category => !existing.some(item =>
          item.code === category.code && item.label === category.label && item.capacity === category.capacity))
          || extras.length !== customFields.length || customFields.some((field, index) =>
            field.key !== extras[index].key || field.label !== extras[index].label ||
            field.fieldType !== extras[index].fieldType || field.required !== extras[index].required)) {
          throw new DomainError("Seçim kesinleşti. Kategori, kontenjan ve başvuru alanları değiştirilemez.");
        }
      }
      await tx.update(events).set({ ...metadata, status: publish ? "published" : "draft" }).where(eq(events.id, eventId));
    } else {
      const [admin] = await tx.select({ id: systemRoles.id }).from(systemRoles).innerJoin(users, eq(users.id, systemRoles.userId))
        .where(and(eq(systemRoles.userId, userId), eq(users.active, true)));
      if (!admin) throw new DomainError("Etkinlik oluşturma yetkin yok.");
      const [event] = await tx.insert(events).values({ ...metadata, status: publish ? "published" : "draft" }).returning({ id: events.id });
      eventId = event.id;
      await tx.insert(eventRoles).values({ eventId, userId, role: "organizer" });
    }
    for (const phase of phases) {
      await tx.insert(eventPhases).values({ eventId, ...phase }).onConflictDoUpdate({
        target: [eventPhases.eventId, eventPhases.kind], set: phase,
      });
    }
    if (!selectionLocked) for (const category of categories) {
      await tx.insert(eventCategories).values({ eventId, ...category }).onConflictDoUpdate({
        target: [eventCategories.eventId, eventCategories.code], set: { label: category.label, capacity: category.capacity },
      });
    }
    const [latest] = await tx.select({ version: themeVersions.version }).from(themeVersions)
      .where(eq(themeVersions.eventId, eventId)).orderBy(desc(themeVersions.version)).limit(1);
    const [lastRule] = await tx.select({ version: eventRuleVersions.version }).from(eventRuleVersions)
      .where(eq(eventRuleVersions.eventId, eventId)).orderBy(desc(eventRuleVersions.version)).limit(1);
    const version = Math.max(latest?.version ?? 0, lastRule?.version ?? 0) + 1;
    const [theme] = await tx.insert(themeVersions).values({
      eventId, version, label: metadata.title, palette, fontKey, homepageLayout: [], publishedAt: publish ? now : null,
    }).returning({ id: themeVersions.id });
    if (publish) {
      await tx.insert(eventThemePublications).values({ eventId, themeVersionId: theme.id, publishedAt: now }).onConflictDoUpdate({
        target: eventThemePublications.eventId, set: { themeVersionId: theme.id, publishedAt: now },
      });
    }
    if (!selectionLocked) {
      const [form] = await tx.insert(formVersions).values({ eventId, version, publishedAt: publish ? now : null }).returning();
      await tx.insert(formFields).values([
        ...baseFields.map((field) => ({ ...field, required: true })), ...customFields,
      ].map((field, position) => ({ ...field, eventId: form.eventId, formVersionId: form.id, position })));
    }
    await tx.insert(eventRuleVersions).values({
      eventId, version, inviteHours, attendanceThreshold: String(attendanceThreshold), publishedAt: publish ? now : null,
    });
    const maxBytes = BigInt(quotaMb) * 1024n * 1024n;
    await tx.insert(storageQuotas).values({ eventId, maxBytes, usedBytes: 0n }).onConflictDoUpdate({
      target: storageQuotas.eventId, set: { maxBytes },
    });
    await tx.insert(auditEntries).values({ actorId: userId, eventId, resourceId: eventId, resourceType: "event", action: publish ? "event.publish" : "event.save-draft" });
    return eventId;
  });
}

export async function archiveEvent(userId: string, eventId: string) {
  return getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, userId);
    if (event.status !== "published") throw new DomainError("Yalnızca yayındaki etkinlik arşivlenebilir.");
    const [publication] = await tx.select().from(eventThemePublications).where(eq(eventThemePublications.eventId, eventId));
    if (!publication) throw new DomainError("Etkinliğin yayınlanmış teması bulunmuyor.");

    const [program, partners, [jam], publishedGames, awards] = await Promise.all([
      tx.select({ title: trainingSessions.title, startsAt: trainingSessions.startsAt, location: trainingSessions.location })
        .from(trainingSessions).where(eq(trainingSessions.eventId, eventId)),
      tx.select({ name: sponsors.name, url: sponsors.url }).from(sponsors).where(eq(sponsors.eventId, eventId)),
      tx.select({ theme: jamSettings.theme }).from(jamSettings)
        .where(and(eq(jamSettings.eventId, eventId), lte(jamSettings.revealAt, new Date()))),
      tx.select({ slug: games.slug, title: submissions.title, genre: submissions.genre }).from(gamePublications)
        .innerJoin(games, eq(games.id, gamePublications.gameId)).innerJoin(submissions, eq(submissions.id, gamePublications.submissionId))
        .where(and(eq(gamePublications.eventId, eventId), lte(gamePublications.publishedAt, new Date()))),
      tx.select({ rank: awardResults.rank, game: submissions.title, category: awardCategories.name }).from(awardResults)
        .innerJoin(awardCategories, eq(awardResults.awardId, awardCategories.id))
        .innerJoin(gamePublications, eq(gamePublications.gameId, awardResults.gameId)).innerJoin(submissions, eq(submissions.id, gamePublications.submissionId))
        .where(and(eq(awardResults.eventId, eventId), lte(awardResults.publishedAt, new Date()), lte(gamePublications.publishedAt, new Date()))),
    ]);
    await tx.insert(archivePublications).values({
      eventId, themeVersionId: publication.themeVersionId, publishedBy: userId,
      snapshot: { title: event.title, year: event.year, description: event.description, location: event.location, program, sponsors: partners, jamTheme: jam?.theme, games: publishedGames, awards },
    });
    await tx.update(events).set({ status: "archived" }).where(eq(events.id, eventId));
    await tx.insert(auditEntries).values({ actorId: userId, eventId, resourceId: eventId, resourceType: "event", action: "event.archive" });
  });
}
