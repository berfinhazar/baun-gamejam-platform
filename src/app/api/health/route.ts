import { sql } from "drizzle-orm";
import { getDb } from "../../../db/client";

export async function GET() {
  try {
    await getDb().execute(sql`select 1 from events limit 1`);
    return new Response("ok", { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response("unavailable", { status: 503 });
  }
}
