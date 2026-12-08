import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { accounts, authTokens, sessions, users } from "../../db/schema";
import { hashPassword } from "./password";

type PasswordToken = "activate" | "reset";

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issuePasswordToken<TResult extends PgQueryResultHKT>(
  db: PgDatabase<TResult>, userId: string, purpose: PasswordToken, expiresAt: Date,
) {
  if (expiresAt <= new Date()) throw new Error("Bağlantı bitiş zamanı gelecekte olmalıdır.");
  const token = randomBytes(32).toString("base64url");
  await db.insert(authTokens).values({ userId, purpose, tokenHash: tokenDigest(token), expiresAt });
  return token;
}

export async function consumePasswordToken<TResult extends PgQueryResultHKT>(
  db: PgDatabase<TResult>, token: string, purpose: PasswordToken, password: string,
) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || password.length < 12 || password.length > 128) return false;

  const digest = tokenDigest(token);
  const candidate = await db.select({ id: authTokens.id }).from(authTokens).where(and(
    eq(authTokens.tokenHash, digest), eq(authTokens.purpose, purpose),
    isNull(authTokens.consumedAt), gt(authTokens.expiresAt, new Date()),
  )).limit(1);

  if (!candidate.length) return false;

  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const now = new Date();
    const [user] = await tx.select({ id: users.id }).from(authTokens)
      .innerJoin(users, eq(users.id, authTokens.userId))
      .where(and(eq(authTokens.id, candidate[0].id), eq(users.active, true))).for("update", { of: users });

    if (!user) return false;

    const [consumed] = await tx.update(authTokens).set({ consumedAt: now }).where(and(
      eq(authTokens.id, candidate[0].id), isNull(authTokens.consumedAt), gt(authTokens.expiresAt, now),
    )).returning({ id: authTokens.id });

    if (!consumed) return false;

    await tx.insert(accounts).values({ userId: user.id, accountId: user.id, providerId: "credential", password: passwordHash })
      .onConflictDoUpdate({
        target: [accounts.providerId, accounts.accountId],
        set: { password: passwordHash, updatedAt: now },
      });
    await tx.update(users).set({ emailVerified: true, updatedAt: now }).where(eq(users.id, user.id));
    await tx.update(authTokens).set({ consumedAt: now }).where(and(eq(authTokens.userId, user.id), isNull(authTokens.consumedAt)));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return true;
  });
}
