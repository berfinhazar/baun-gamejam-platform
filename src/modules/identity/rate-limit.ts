import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { signInLimits } from "../../db/schema";

/** Uses only headers that the hosting proxy overwrites. Without one, visitors share a counter. */
export function clientAddress(headers: Headers) {
  const { TRUST_CADDY_PROXY, RENDER } = process.env;
  if (TRUST_CADDY_PROXY === "true") return headers.get("x-real-ip") ?? "unknown";
  // Render serves every request through Cloudflare. X-Forwarded-For can be extended by the visitor.
  if (RENDER === "true") return headers.get("cf-connecting-ip") ?? "unknown";
  return "local";
}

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
