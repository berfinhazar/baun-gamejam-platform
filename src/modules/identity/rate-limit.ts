import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { signInLimits } from "../../db/schema";

export async function consumeSignInAttempt<TResult extends PgQueryResultHKT>(
  db: PgDatabase<TResult>,
  secret: string,
  scope: string,
  value: string,
  limit: number,
  now = new Date(),
): Promise<boolean> {
  const key = createHmac("sha256", secret).update(scope).update("\0").update(value).digest("hex");
  const expiresAt = new Date(now.getTime() + 15 * 60_000);
  const [entry] = await db.insert(signInLimits).values({ key, hits: 1, expiresAt })
    .onConflictDoUpdate({
      target: signInLimits.key,
      set: {
        hits: sql`case when ${signInLimits.expiresAt} <= ${now.toISOString()}::timestamptz then 1 else least(${signInLimits.hits}, ${limit}) + 1 end`,
        expiresAt: sql`case when ${signInLimits.expiresAt} <= ${now.toISOString()}::timestamptz then ${expiresAt.toISOString()}::timestamptz else ${signInLimits.expiresAt} end`,
      },
    }).returning({ hits: signInLimits.hits });

  return entry.hits <= limit;
}
