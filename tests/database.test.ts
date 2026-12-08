import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";
import { seedDemo } from "../src/db/seed";

const client = new PGlite();
const db = drizzle(client);
const now = new Date("2026-12-08T12:00:00Z");

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seedDemo(db, now);
});

afterAll(async () => client.close());

describe("PostgreSQL migrasyonu ve sentetik veri", () => {
  it("şema, uygulanan migrasyon ve ER tablosu listelerini eşit tutar", async () => {
    const expected = Object.values(schema).map((table) => getTableConfig(table).name).sort();
    const actual = await client.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by tablename",
    );
    const diagram = readFileSync("docs/ER.md", "utf8");
    expect(actual.rows.map((row) => row.tablename).sort()).toEqual(expected);
    expect(Array.from(diagram.matchAll(/^    (\w+) \{$/gm), (match) => match[1]).sort()).toEqual(expected);
  });

  it("seed tekrarında üç etkinlik ve özgün arşiv temasını korur", async () => {
    await seedDemo(db, new Date("2027-01-08T12:00:00Z"));
    expect(await db.select().from(schema.events)).toHaveLength(3);
    expect(await db.select().from(schema.users)).toHaveLength(7);
    expect(await db.select().from(schema.archivePublications)).toHaveLength(1);
    const current = await requireEvent("demo-basvuru");
    const [phase] = await db.select().from(schema.eventPhases).where(and(
      eq(schema.eventPhases.eventId, current.id), eq(schema.eventPhases.kind, "application"),
    ));
    expect(phase.startsAt < now && phase.endsAt > now).toBe(true);
    const training = await requireEvent("demo-egitim");
    const [trainingPhase] = await db.select().from(schema.eventPhases).where(and(
      eq(schema.eventPhases.eventId, training.id), eq(schema.eventPhases.kind, "training"),
    ));
    expect(trainingPhase.startsAt < now && trainingPhase.endsAt > now).toBe(true);
  });

  it("başka etkinliğin temasını bağlamayı ve negatif kotayı reddeder", async () => {
    const current = await requireEvent("demo-basvuru");
    const archived = await requireEvent("demo-arsiv");
    const [theme] = await db.select().from(schema.themeVersions).where(eq(schema.themeVersions.eventId, archived.id));
    await expect(db.update(schema.eventThemePublications).set({
      themeVersionId: theme.id,
    }).where(eq(schema.eventThemePublications.eventId, current.id))).rejects.toMatchObject({
      cause: { code: "23503" },
    });
    await expect(db.insert(schema.eventCategories).values({
      eventId: current.id, code: "invalid", label: "Geçersiz", capacity: -1,
    })).rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("takım ön izlemesini saklar ve iki aktif üyeliği engeller", async () => {
    const event = await requireEvent("demo-egitim");
    const [teamRule] = await db.select().from(schema.teamRules).where(eq(schema.teamRules.eventId, event.id));
    const [category] = await db.select().from(schema.eventCategories).where(eq(schema.eventCategories.eventId, event.id));
    const [organizer] = await db.select().from(schema.users).where(eq(schema.users.email, "organizer@gamejam.example.test"));
    const [participant] = await db.select().from(schema.users).where(eq(schema.users.email, "participant@gamejam.example.test"));
    const [published, preview] = await db.insert(schema.teamGenerations).values([
      { eventId: event.id, teamRuleId: teamRule.id, actorId: organizer.id, randomSeed: "test-1", state: "published" },
      { eventId: event.id, teamRuleId: teamRule.id, actorId: organizer.id, randomSeed: "test-2", state: "preview" },
    ]).returning();
    const [currentTeam, previewTeam] = await db.insert(schema.teams).values([
      { eventId: event.id, generationId: published.id, slug: "current", name: "Mevcut takım" },
      { eventId: event.id, generationId: preview.id, slug: "preview", name: "Ön izleme takımı" },
    ]).returning();
    const member = { eventId: event.id, userId: participant.id, categoryId: category.id };
    await db.insert(schema.teamMembers).values({ ...member, teamId: currentTeam.id, joinedAt: now });
    const [draftMember] = await db.insert(schema.teamMembers).values({ ...member, teamId: previewTeam.id }).returning();
    expect(draftMember.joinedAt).toBeNull();
    await expect(db.update(schema.teamMembers).set({ joinedAt: now }).where(eq(schema.teamMembers.id, draftMember.id)))
      .rejects.toMatchObject({ cause: { code: "23505" } });
  });

  it("öğrenci kimliği ve normalize e-posta için mükerrer başvuruyu reddeder", async () => {
    const event = await requireEvent("demo-basvuru");
    const [form] = await db.select().from(schema.formVersions).where(eq(schema.formVersions.eventId, event.id));
    const [category] = await db.select().from(schema.eventCategories).where(eq(schema.eventCategories.eventId, event.id));
    const [department] = await db.select().from(schema.departments);
    const [file] = await db.insert(schema.files).values({
      eventId: event.id, storageKey: "test/transcript.pdf", originalName: "demo.pdf",
      mimeType: "application/pdf", bytes: 100n, sha256: "0".repeat(64), access: "private", scanState: "clean",
    }).returning();
    const [student, otherStudent] = await db.insert(schema.studentIdentities).values([
      { studentNumberHash: "demo-1", studentNumberCiphertext: "synthetic-1" },
      { studentNumberHash: "demo-2", studentNumberCiphertext: "synthetic-2" },
    ]).returning();
    const application = {
      eventId: event.id, formVersionId: form.id, categoryId: category.id, studentId: student.id,
      email: "student@example.test", fullName: "Demo Öğrenci", phone: "0000000000",
      departmentId: department.id, classYear: 2, gpa: "3.25", transcriptId: file.id,
      emailVerifiedAt: now, status: "submitted" as const,
    };
    await db.insert(schema.applications).values(application);
    await expect(db.insert(schema.applications).values({
      ...application, email: "other@example.test",
    })).rejects.toMatchObject({ cause: { code: "23505" } });
    await expect(db.insert(schema.applications).values({
      ...application, studentId: otherStudent.id,
    })).rejects.toMatchObject({ cause: { code: "23505" } });
  });
});

async function requireEvent(slug: string) {
  const [event] = await db.select().from(schema.events).where(eq(schema.events.slug, slug));
  if (!event) throw new Error(`Demo etkinliği eksik: ${slug}`);
  return event;
}
