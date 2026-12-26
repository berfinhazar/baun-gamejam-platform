import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, it } from "vitest";
import { seedDemo } from "../src/db/seed";
import { events, users } from "../src/db/schema";
import { eventReport, filterReport, reportQuery } from "../src/modules/operations/statistics";

it("organizatör yetkisini denetler ve raporda Türkçe filtre uygular", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seedDemo(db, new Date("2026-12-08T12:00:00Z"));
    const [event] = await db.select().from(events);
    const organizer = (await db.select().from(users)).find(user => user.email.startsWith("organizer@"))!;
    expect(await eventReport({ userId: organizer.id, roles: [], systemAdmin: true }, event.id, "", "")).toBeNull();
    const { rows } = await db.execute<Parameters<typeof filterReport>[0][number]>(reportQuery(event.id, organizer.id));
    const result = filterReport(rows, "education", "EĞİTİM SAATİ");
    expect(result.rows.map(row => row.label).sort()).toEqual(["Gerçekleşen", "Planlanan"]);
    expect(filterReport(rows, "years", "Başvuru").rows.length).toBeGreaterThan(0);
    const other = await db.execute(reportQuery(event.id, crypto.randomUUID()));
    expect(other.rows.some(row => row.section === "years")).toBe(false);
  } finally {
    await client.close();
  }
});
