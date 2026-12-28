import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { seedDemo } from "../src/db/seed";
import { seedDemoSelection } from "../src/db/demo-selection";
import { accounts, users } from "../src/db/schema";
import { hashPassword } from "../src/modules/identity/password";
import { sql } from "drizzle-orm";

if (!process.env.DATABASE_URL || !["development", "test"].includes(process.env.APP_ENV ?? "")) {
  throw new Error("Seed yalnızca APP_ENV=development veya APP_ENV=test ve DATABASE_URL ile çalışır.");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  const db = drizzle(pool);
  const password = process.env.DEMO_PASSWORD;
  if (password && (password.length < 12 || password.length > 128)) {
    throw new Error("DEMO_PASSWORD 12–128 karakter olmalıdır.");
  }

  await seedDemo(db);
  await seedDemoSelection(db);
  if (password) {
    const profiles = await db.select({ id: users.id }).from(users)
      .where(sql`${users.email} in (
        'administrator@gamejam.example.test', 'organizer@gamejam.example.test',
        'instructor@gamejam.example.test', 'assistant@gamejam.example.test',
        'juror@gamejam.example.test', 'participant@gamejam.example.test', 'applicant@gamejam.example.test'
      )`);
    const values = await Promise.all(profiles.map(async ({ id }) => ({
      userId: id, accountId: id, providerId: "credential", password: await hashPassword(password),
    })));
    await db.insert(accounts).values(values).onConflictDoNothing();
  }
  console.log("Sentetik etkinlikler ve rol profilleri hazır.");
} finally {
  await pool.end();
}
