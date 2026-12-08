import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { and, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { getDb } from "../../db/client";
import { accounts, sessions, users, verifications } from "../../db/schema";
import { hashPassword, verifyPassword } from "./password";

export function createAuth<TResult extends PgQueryResultHKT>(
  db: PgDatabase<TResult>,
  settings: { origin: string; secret: string },
) {
  return betterAuth({
    appName: "BAÜN Game Jam",
    baseURL: settings.origin,
    secret: settings.secret,
    trustedOrigins: [settings.origin],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    session: {
      expiresIn: 8 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: false },
    logger: { disabled: true },
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: settings.origin.startsWith("https:"),
      defaultCookieAttributes: { sameSite: "lax", httpOnly: true, path: "/" },
    },
    databaseHooks: {
      session: {
        create: {
          before: async ({ userId }) => {
            const [user] = await db.select({ id: users.id }).from(users)
              .where(and(eq(users.id, userId), eq(users.active, true))).limit(1);
            return user !== undefined;
          },
        },
      },
    },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function authSettings() {
  const url = process.env.BETTER_AUTH_URL;
  const secret = process.env.BETTER_AUTH_SECRET;

  if (!url || !secret || secret.length < 32) throw new Error("BETTER_AUTH_URL ve en az 32 karakterlik BETTER_AUTH_SECRET gerekli.");

  const parsed = new URL(url);
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.origin !== url.replace(/\/$/, "") || (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:"))) {
    throw new Error("Kimlik origin'i HTTPS veya yerel HTTP olmalıdır.");
  }

  return { origin: parsed.origin, secret };
}

export function getAuth() {
  return auth ??= createAuth(getDb(), authSettings());
}
