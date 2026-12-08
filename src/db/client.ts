import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

let database: (NodePgDatabase & { $client: Pool }) | undefined;

export function getDb() {
  if (!database) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL gerekli.");
    database = drizzle(new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));
  }

  return database;
}
