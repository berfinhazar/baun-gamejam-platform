import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { seedDemo } from "../src/db/seed";

if (!process.env.DATABASE_URL || !["development", "test"].includes(process.env.APP_ENV ?? "")) {
  throw new Error("Seed yalnızca APP_ENV=development veya APP_ENV=test ve DATABASE_URL ile çalışır.");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  await seedDemo(drizzle(pool));
  console.log("Sentetik etkinlikler ve rol profilleri hazır.");
} finally {
  await pool.end();
}
