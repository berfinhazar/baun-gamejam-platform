import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as nodeDrizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as nodeMigrate } from "drizzle-orm/node-postgres/migrator";
import { drizzle as liteDrizzle } from "drizzle-orm/pglite";
import { migrate as liteMigrate } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";

const folder = { migrationsFolder: "./drizzle" };
let current: NodePgDatabase | undefined;

/** Gerçek PostgreSQL ile eş zamanlılık, birden çok bağlantı üzerinden sınanır. */
export const realPostgres = Boolean(process.env.TEST_DATABASE_URL);

export function testDb() {
  if (!current) throw new Error("Test veritabanı hazır değil.");
  return current;
}

/**
 * TEST_DATABASE_URL varsa her test dosyası kendi geçici veritabanını kurar ve sonunda siler.
 * Yoksa aynı testler tek bağlantılı PGlite ile çalışır.
 */
export async function openTestDb() {
  const target = process.env.TEST_DATABASE_URL;
  if (!target) {
    const client = new PGlite();
    const lite = liteDrizzle(client);
    await liteMigrate(lite, folder);
    current = lite as unknown as NodePgDatabase;
    return () => client.close();
  }
  if (!["localhost", "127.0.0.1", "postgres"].includes(new URL(target).hostname)) throw new Error("Testler yalnızca yerel veritabanında çalışır.");
  const name = `gamejam_test_${randomBytes(6).toString("hex")}`;
  const admin = new Pool({ connectionString: target, max: 1 });
  await admin.query(`create database ${name}`);
  const url = new URL(target);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString(), max: 10 });
  const database = nodeDrizzle(pool);
  await nodeMigrate(database, folder);
  current = database;
  return async () => {
    await pool.end();
    await admin.query(`drop database ${name}`);
    await admin.end();
  };
}
