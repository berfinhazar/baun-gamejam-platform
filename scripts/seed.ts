import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { seedDemo } from "../src/db/seed";
import { seedDemoSelection } from "../src/db/demo-selection";
import { seedDemoApplicants } from "../src/db/demo-applicants";
import { seedDemoShowcase } from "../src/db/demo-showcase";
import { accounts, sessions, users } from "../src/db/schema";
import { hashPassword, verifyPassword } from "../src/modules/identity/password";
import { and, eq, sql } from "drizzle-orm";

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
  if (process.env.APP_DATA_KEY) {
    const added = await seedDemoApplicants(db);
    if (added) console.log(`${added} kurgu başvuru eklendi.`);
    if (await seedDemoShowcase(db)) console.log("Atölye etkinliğine kurgu takım, yarışma ve bütçe eklendi.");
  } else console.log("APP_DATA_KEY tanımlı değil. Kurgu başvurular eklenmedi.");
  // Runs after the applicants so that they receive the synthetic AI consent.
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
    // A password changed in the demo host's settings also has to reach accounts created earlier.
    if (process.env.DEMO_ACCESS === "true") for (const value of values) {
      const own = and(eq(accounts.providerId, "credential"), eq(accounts.accountId, value.accountId));
      const [account] = await db.select({ password: accounts.password }).from(accounts).where(own);
      if (account?.password && await verifyPassword({ hash: account.password, password })) continue;
      await db.update(accounts).set({ password: value.password, updatedAt: new Date() }).where(own);
      await db.delete(sessions).where(eq(sessions.userId, value.userId));
    }
  }
  console.log("Sentetik etkinlikler ve rol profilleri hazır.");
} finally {
  await pool.end();
}
