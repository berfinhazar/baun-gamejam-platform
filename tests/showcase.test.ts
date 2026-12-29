import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema";
import { seedDemo } from "../src/db/seed";
import { seedDemoShowcase } from "../src/db/demo-showcase";
import { loadEventPage } from "../src/modules/events/public";
import { archiveEvent } from "../src/modules/events/service";
import { openTestDb, testDb } from "./support/database";

vi.mock("../src/db/client", async () => ({ getDb: (await import("./support/database")).testDb }));

let close: () => Promise<void>;
beforeAll(async () => { vi.stubEnv("APP_DATA_KEY", "1".repeat(64)); close = await openTestDb(); });
afterAll(async () => close());

it("atölye örneği bir kez kurulur ve yalnızca kurgu adresler içerir", async () => {
  await seedDemo(testDb());
  expect(await seedDemoShowcase(testDb())).toBe(true);
  await seedDemo(testDb());
  expect(await seedDemoShowcase(testDb())).toBe(false);
  expect(await testDb().select().from(schema.teams)).toHaveLength(3);
  const people = await testDb().select().from(schema.users);
  expect(people).toHaveLength(12);
  expect(people.every(({ email }) => email.endsWith(".test"))).toBe(true);
});

it("arşiv ekip, takım ve sayıları saklar, katılımcı adı ve kapalı medya yayınlamaz", async () => {
  const db = testDb();
  const eventId = "c0de0000-0000-4000-8000-000000000101";
  const [event] = await db.select().from(schema.events).where(eq(schema.events.id, eventId));
  const [organizer] = await db.select({ id: schema.eventRoles.userId }).from(schema.eventRoles)
    .where(and(eq(schema.eventRoles.eventId, eventId), eq(schema.eventRoles.role, "organizer")));
  const posts = await db.insert(schema.mediaPosts).values([
    { eventId, authorId: organizer.id, caption: "Açık kare", visibility: "public", state: "published" },
    { eventId, authorId: organizer.id, caption: "Ekip içi", visibility: "event", state: "published" },
    { eventId, authorId: organizer.id, caption: "Gizlenen", visibility: "public", state: "hidden" }]).returning();
  for (const [index, post] of posts.entries()) {
    const [file] = await db.insert(schema.files).values({ eventId, ownerId: organizer.id, storageKey: `media/${eventId}/${index}`, originalName: `${index}.webp`,
      mimeType: "image/webp", bytes: 10n, sha256: String(index).repeat(64), access: "event", scanState: "clean" }).returning();
    await db.insert(schema.mediaAssets).values({ eventId, postId: post.id, fileId: file.id, position: 0 });
  }
  await archiveEvent(organizer.id, eventId);
  const page = await loadEventPage(event.slug);
  if (!page?.archived) throw new Error("Arşiv sayfası açılmadı");
  expect(page.media.map(({ caption }) => caption)).toEqual(["Açık kare"]);
  const snapshot = page.archived.snapshot as { teams: { name: string; members: number }[]; stats: { participants: number } };
  expect(snapshot.teams.map(({ name }) => name)).toEqual(["Fener Ekibi", "Yankı Ekibi"]);
  expect(snapshot.stats.participants).toBe(snapshot.teams.reduce((total, team) => total + team.members, 0));
  const members = await db.select({ name: schema.users.name }).from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.teamMembers.userId)).where(eq(schema.teamMembers.eventId, eventId));
  expect(members.length).toBeGreaterThan(0);
  for (const { name } of members) expect(JSON.stringify(snapshot)).not.toContain(name);
});
