import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema";
import { seedDemo } from "../src/db/seed";
import { seedDemoShowcase } from "../src/db/demo-showcase";
import { openTestDb, testDb } from "./support/database";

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
