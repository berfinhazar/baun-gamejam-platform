import { and, asc, count, desc, eq, isNotNull, isNull, lte, sum } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import {
  applications, archivePublications, auditEntries, awardCategories, awardResults, gamePublications, games, submissions, eventCategories, eventFaqs, eventPeople, eventPhases, eventRoles, eventRuleVersions,
  events, eventThemePublications, formFields, formVersions, jamSettings, sponsors, systemRoles,
  themeVersions, trainingSessions, users, storageQuotas, teamGenerations, teamMembers, teams,
} from "../../db/schema";
import { parsePalette } from "../../theme/tokens";
import { recordFile, type StoredFile } from "../delivery/files";
import { pageSections, type PageSection } from "./sections";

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

export type ThemeImages = Partial<Record<"logoKey" | "coverKey" | "backgroundKey", StoredFile>>;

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
  layout: z.array(z.enum(Object.keys(pageSections) as [PageSection, ...PageSection[]])).default([])
    .refine((list) => new Set(list).size === list.length),
}).refine(({ phases, publish }) => !publish || phases.some(({ kind, visible }) => kind === "application" && visible));

export async function saveEvent(userId: string, input: z.infer<typeof eventInput>, eventId?: string, images: ThemeImages = {}) {
  return getDb().transaction(async (tx) => {
    const { phases, categories, customFields, inviteHours, attendanceThreshold, fontKey, palette, publish, quotaMb, layout, ...metadata } = input;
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
    const [latest] = await tx.select().from(themeVersions)
      .where(eq(themeVersions.eventId, eventId)).orderBy(desc(themeVersions.version)).limit(1);
    const [lastRule] = await tx.select({ version: eventRuleVersions.version }).from(eventRuleVersions)
      .where(eq(eventRuleVersions.eventId, eventId)).orderBy(desc(eventRuleVersions.version)).limit(1);
    const version = Math.max(latest?.version ?? 0, lastRule?.version ?? 0) + 1;
    const maxBytes = BigInt(quotaMb) * 1024n * 1024n;
    await tx.insert(storageQuotas).values({ eventId, maxBytes, usedBytes: 0n }).onConflictDoUpdate({
      target: storageQuotas.eventId, set: { maxBytes },
    });
    // Görseller yeni sürüme taşınır. Eski sürümler ve arşiv kendi görsellerini korur.
    const artwork = { logoKey: latest?.logoKey, coverKey: latest?.coverKey, backgroundKey: latest?.backgroundKey };
    for (const [slot, stored] of Object.entries(images)) {
      artwork[slot as keyof ThemeImages] = await recordFile(tx, stored, eventId, userId, "public");
    }
    const [theme] = await tx.insert(themeVersions).values({
      eventId, version, label: metadata.title, palette, fontKey, ...artwork, homepageLayout: layout, publishedAt: publish ? now : null,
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
    await tx.insert(auditEntries).values({ actorId: userId, eventId, resourceId: eventId, resourceType: "event", action: publish ? "event.publish" : "event.save-draft" });
    return eventId;
  });
}

/** Ayarları, temayı ve kuralları yeni bir taslağa taşır. Başvuru, katılımcı ve dosya kopyalanmaz. */
export async function copyEvent(userId: string, sourceId: string, slug: string, year: number) {
  return getDb().transaction(async (tx) => {
    const source = await lockOrganizer(tx, sourceId, userId);
    const [taken] = await tx.select({ id: events.id }).from(events).where(eq(events.slug, slug));
    if (taken) throw new DomainError("Bu adres kodu kullanılıyor.");
    const [event] = await tx.insert(events).values({ slug, year, title: source.title, description: source.description, location: source.location,
      contactEmail: source.contactEmail, rules: source.rules, timezone: source.timezone, status: "draft", copiedFromId: source.id }).returning({ id: events.id });
    const eventId = event.id;
    await tx.insert(eventRoles).values({ eventId, userId, role: "organizer" });

    const categories = await tx.select().from(eventCategories).where(eq(eventCategories.eventId, sourceId));
    if (categories.length) await tx.insert(eventCategories).values(categories.map(({ code, label, capacity }) => ({ eventId, code, label, capacity })));
    const phases = await tx.select().from(eventPhases).where(eq(eventPhases.eventId, sourceId));
    const shift = (date: Date) => { const next = new Date(date); next.setUTCFullYear(next.getUTCFullYear() + year - source.year); return next; };
    if (phases.length) await tx.insert(eventPhases).values(phases.map(({ kind, startsAt, endsAt, visible }) => ({ eventId, kind, visible, startsAt: shift(startsAt), endsAt: shift(endsAt) })));
    const faqs = await tx.select().from(eventFaqs).where(eq(eventFaqs.eventId, sourceId));
    if (faqs.length) await tx.insert(eventFaqs).values(faqs.map(({ question, answer, position }) => ({ eventId, question, answer, position })));

    const [theme] = await tx.select().from(themeVersions).where(eq(themeVersions.eventId, sourceId)).orderBy(desc(themeVersions.version)).limit(1);
    // Görseller kaynak etkinliğin dosyalarıdır, yeni etkinlikte yeniden yüklenir.
    if (theme) await tx.insert(themeVersions).values({ eventId, version: 1, label: theme.label, palette: theme.palette, fontKey: theme.fontKey, homepageLayout: theme.homepageLayout });
    const [rule] = await tx.select().from(eventRuleVersions).where(eq(eventRuleVersions.eventId, sourceId)).orderBy(desc(eventRuleVersions.version)).limit(1);
    if (rule) await tx.insert(eventRuleVersions).values({ eventId, version: 1, inviteHours: rule.inviteHours, attendanceThreshold: rule.attendanceThreshold });
    const [form] = await tx.select().from(formVersions).where(eq(formVersions.eventId, sourceId)).orderBy(desc(formVersions.version)).limit(1);
    if (form) {
      const [copy] = await tx.insert(formVersions).values({ eventId, version: 1 }).returning({ id: formVersions.id });
      const items = await tx.select().from(formFields).where(eq(formFields.formVersionId, form.id));
      if (items.length) await tx.insert(formFields).values(items.map(({ key, label, fieldType, required, position }) => ({ eventId, formVersionId: copy.id, key, label, fieldType, required, position })));
    }
    const [quota] = await tx.select().from(storageQuotas).where(eq(storageQuotas.eventId, sourceId));
    if (quota) await tx.insert(storageQuotas).values({ eventId, maxBytes: quota.maxBytes, usedBytes: 0n });
    await tx.insert(auditEntries).values({ actorId: userId, eventId, resourceId: eventId, resourceType: "event", action: "event.copy", reason: source.slug });
    return eventId;
  });
}

export const contentInput = z.object({
  faqs: z.array(z.object({ question: z.string().trim().min(1).max(300), answer: z.string().trim().min(1).max(3000) })).max(40),
  people: z.array(z.object({ userId: z.uuid(), roleLabel: z.string().trim().min(1).max(80), publicName: z.string().trim().min(1).max(120), bio: z.string().trim().max(600) })).max(60)
    .refine((list) => new Set(list.map((row) => `${row.userId}:${row.roleLabel}`)).size === list.length),
});

export async function saveContent(userId: string, eventId: string, { faqs, people }: z.infer<typeof contentInput>) {
  await getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, userId);
    if (event.status === "archived") throw new DomainError("Arşivlenmiş etkinlik düzenlenemez.");
    const staff = await tx.selectDistinct({ id: eventRoles.userId }).from(eventRoles).where(and(eq(eventRoles.eventId, eventId), isNull(eventRoles.revokedAt)));
    if (people.some((person) => !staff.some(({ id }) => id === person.userId))) throw new DomainError("Kişinin bu etkinlikte rolü bulunmuyor.");
    await tx.delete(eventFaqs).where(eq(eventFaqs.eventId, eventId));
    if (faqs.length) await tx.insert(eventFaqs).values(faqs.map((row, position) => ({ ...row, eventId, position })));
    await tx.delete(eventPeople).where(eq(eventPeople.eventId, eventId));
    if (people.length) await tx.insert(eventPeople).values(people.map((row, position) => ({ ...row, eventId, position })));
    await tx.insert(auditEntries).values({ actorId: userId, eventId, resourceId: eventId, resourceType: "event", action: "event.content" });
  });
}

export async function archiveEvent(userId: string, eventId: string) {
  return getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, userId);
    if (event.status !== "published") throw new DomainError("Yalnızca yayındaki etkinlik arşivlenebilir.");
    const [publication] = await tx.select().from(eventThemePublications).where(eq(eventThemePublications.eventId, eventId));
    if (!publication) throw new DomainError("Etkinliğin yayınlanmış teması bulunmuyor.");

    const [program, partners, [jam], publishedGames, awards, people, roster, [applied], [taught]] = await Promise.all([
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
      tx.select({ name: eventPeople.publicName, role: eventPeople.roleLabel }).from(eventPeople).where(eq(eventPeople.eventId, eventId)).orderBy(asc(eventPeople.position)),
      // Katılımcı adları kişisel veridir. Arşive yalnız takım adı ve üye sayısı girer.
      tx.select({ name: teams.name, members: count(teamMembers.id) }).from(teams)
        .innerJoin(teamGenerations, and(eq(teamGenerations.id, teams.generationId), eq(teamGenerations.state, "published")))
        .leftJoin(teamMembers, and(eq(teamMembers.teamId, teams.id), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)))
        .where(eq(teams.eventId, eventId)).groupBy(teams.id, teams.name).orderBy(asc(teams.name)),
      tx.select({ total: count() }).from(applications).where(eq(applications.eventId, eventId)),
      tx.select({ minutes: sum(trainingSessions.actualMinutes) }).from(trainingSessions).where(eq(trainingSessions.eventId, eventId)),
    ]);
    await tx.insert(archivePublications).values({
      eventId, themeVersionId: publication.themeVersionId, publishedBy: userId,
      snapshot: { title: event.title, year: event.year, description: event.description, location: event.location, program, sponsors: partners, jamTheme: jam?.theme, games: publishedGames, awards, people, teams: roster,
        stats: { applications: applied.total, participants: roster.reduce((total, team) => total + team.members, 0), trainingMinutes: Number(taught.minutes ?? 0) } },
    });
    await tx.update(events).set({ status: "archived" }).where(eq(events.id, eventId));
    await tx.insert(auditEntries).values({ actorId: userId, eventId, resourceId: eventId, resourceType: "event", action: "event.archive" });
  });
}
