import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema";
import { seedDemo } from "../src/db/seed";
import { finalizeSelection, previewSelection, promoteReserves } from "../src/modules/admissions/final-list";
import { recordEvidence, respondToInvitation } from "../src/modules/admissions/review";
import { openForm } from "../src/modules/admissions/form";

const client = new PGlite();
const db = drizzle(client);
vi.mock("../src/db/client", () => ({ getDb: () => db }));

beforeAll(async () => {
  vi.stubEnv("APP_DATA_KEY", "1".repeat(64));
  vi.stubEnv("BETTER_AUTH_URL", "https://gamejam.example.test");
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seedDemo(db, new Date());
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await client.close();
});

it("eski listeyi ve eksik incelemeyi reddeder, seçimden sonra boşalan yerleri sıra ile doldurur", async () => {
  const [event] = await db.select().from(schema.events).where(eq(schema.events.slug, "demo-basvuru"));
  const eventId = event.id;
  const [organizer] = await db.select().from(schema.users).where(eq(schema.users.email, "organizer@gamejam.example.test"));
  const [category] = await db.update(schema.eventCategories).set({ capacity: 1 })
    .where(eq(schema.eventCategories.eventId, eventId)).returning();
  const [rule] = await db.update(schema.selectionRuleVersions).set({ classBonus: 10, tieBreak: "gpa" })
    .where(eq(schema.selectionRuleVersions.eventId, eventId)).returning();
  const [criterion] = await db.insert(schema.selectionCriteria).values({
    eventId, ruleVersionId: rule.id, label: "Deneyim", weight: "100", minScore: "0", maxScore: "100",
  }).returning();
  const form = await openForm(db, eventId);
  const [department] = await db.select().from(schema.departments);
  const ids: string[] = [];
  const files: string[] = [];
  for (let index = 0; index < 3; index++) {
    const [student] = await db.insert(schema.studentIdentities).values({
      studentNumberHash: "synthetic-" + index, studentNumberCiphertext: "example",
    }).returning();
    const [file] = await db.insert(schema.files).values({
      eventId, storageKey: "test/" + index, originalName: "demo.pdf", mimeType: "application/pdf",
      bytes: 100n, sha256: "0".repeat(64), access: "private", scanState: "clean",
    }).returning();
    const [application] = await db.insert(schema.applications).values({
      eventId, formVersionId: form!.id, categoryId: category.id, studentId: student.id,
      email: `candidate${index}@example.test`, fullName: "Demo " + index, phone: "0000000000",
      departmentId: department.id, classYear: index === 0 ? 2 : 1, gpa: index === 2 ? null : String(2 + index),
      transcriptId: file.id, emailVerifiedAt: new Date(), status: "submitted",
    }).returning();
    ids.push(application.id);
    files.push(file.id);
    const [review] = await db.insert(schema.candidateReviews).values({
      eventId, applicationId: application.id, organizerId: organizer.id, ruleVersionId: rule.id, completedAt: new Date(),
    }).returning();
    await db.insert(schema.candidateScores).values({
      eventId, reviewId: review.id, criterionId: criterion.id, score: index === 0 ? "75" : "80",
    });
    if (index !== 2) await recordEvidence(organizer.id, eventId, application.id, true, "Belge geçerli", file.id, String(2 + index));
  }
  const preview = () => previewSelection(organizer.id, eventId);
  const confirm = (digest: string) => finalizeSelection(organizer.id, eventId, digest, "Puan sırasına göre");
  const incomplete = await preview();
  await expect(confirm(incomplete.digest)).rejects.toThrow("incelemesini");
  await expect(recordEvidence(organizer.id, eventId, ids[2], true, "Kontrol", files[1], "3")).rejects.toThrow("Belge değişti");
  for (const invalid of ["", "4.1", "-1", "NaN"]) {
    await expect(recordEvidence(organizer.id, eventId, ids[2], true, "Kontrol", files[2], invalid)).rejects.toThrow("GANO");
  }
  await recordEvidence(organizer.id, eventId, ids[2], true, "Belge geçerli", files[2], "4,00");
  const stale = await preview();
  await db.update(schema.candidateScores).set({ score: "81" }).where(eq(schema.candidateScores.score, "80"));
  await expect(confirm(stale.digest)).rejects.toThrow("Liste değişti");
  expect(await db.select().from(schema.selectionDecisions)).toHaveLength(0);
  const current = await preview();
  expect(current.groups.flatMap(group => group.candidates.map(row => row.id))).toEqual([ids[0], ids[2], ids[1]]);
  await confirm(current.digest);
  await expect(confirm(current.digest)).rejects.toThrow("Seçim kapalı");
  expect(await openForm(db, eventId)).toBeNull();
  await expect(recordEvidence(organizer.id, eventId, ids[2], false, "İncele", files[2])).rejects.toThrow("kesinleşti");
  const [first] = await db.select().from(schema.invitations).where(eq(schema.invitations.eventId, eventId));
  const [accepted] = await db.select().from(schema.applications).where(eq(schema.applications.id, first.applicationId));
  await respondToInvitation(accepted.userId!, first.id, false);
  await promoteReserves();
  await promoteReserves();
  const pending = () => db.select().from(schema.invitations).where(eq(schema.invitations.status, "pending"));
  expect((await pending()).map(row => row.applicationId)).toEqual([ids[2]]);
  await db.update(schema.invitations).set({ expiresAt: new Date(Date.now() - 1000), issuedAt: new Date(Date.now() - 2000) })
    .where(eq(schema.invitations.applicationId, ids[2]));
  await promoteReserves();
  expect(await db.select().from(schema.invitations).where(eq(schema.invitations.applicationId, ids[1]))).toHaveLength(1);
});
