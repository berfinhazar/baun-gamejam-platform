import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, it } from "vitest";
import { accounts, authTokens, sessions, users } from "../src/db/schema";
import { createAuth } from "../src/modules/identity/auth";
import { consumePasswordToken, issuePasswordToken } from "../src/modules/identity/credentials";
import { hashPassword } from "../src/modules/identity/password";
import { consumeSignInAttempt } from "../src/modules/identity/rate-limit";

const client = new PGlite();
const db = drizzle(client);
const origin = "https://jam.example.test";
const secret = "unit-test-secret-01234567890123456789";
const password = "Fixture-passphrase-2026";
const auth = createAuth(db, { origin, secret });

beforeAll(async () => migrate(db, { migrationsFolder: "./drizzle" }));
afterAll(async () => client.close());

async function createUser(email: string, active = true) {
  const [user] = await db.insert(users).values({ name: "Demo", email, emailVerified: true, active }).returning();
  const digest = await hashPassword(password);
  expect(digest.startsWith("$argon2id$")).toBe(true);
  await db.insert(accounts).values({ userId: user.id, accountId: user.id, providerId: "credential", password: digest });
  return user;
}

function signIn(email: string, value = password) {
  return auth.handler(new Request(origin + "/api/auth/sign-in/email", {
    method: "POST", headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email, password: value, rememberMe: false }),
  }));
}

it("girişte hosta özel güvenli çerez oluşturur ve silinen DB oturumunu yeniden kullanmaz", async () => {
  const user = await createUser("active@example.test");
  const result = await signIn(user.email);
  expect(result.status).toBe(200);
  const rawCookie = result.headers.getSetCookie().find((value) => value.includes("session_token"))!;
  expect(rawCookie).toMatch(/HttpOnly/i);
  expect(rawCookie).toMatch(/Secure/i);
  expect(rawCookie).toMatch(/SameSite=Lax/i);
  expect(rawCookie).not.toMatch(/Domain=/i);
  const headers = new Headers({ cookie: rawCookie.split(";")[0] });
  expect((await auth.api.getSession({ headers }))?.user.id).toBe(user.id);
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  expect(await auth.api.getSession({ headers })).toBeNull();

  const inactive = await createUser("inactive@example.test", false);
  expect((await signIn(inactive.email)).ok).toBe(false);
});

it("parola tokenını hash olarak saklar, eşzamanlı kullanımda bir kez tüketir ve oturumları iptal eder", async () => {
  const user = await createUser("reset@example.test");
  expect((await signIn(user.email)).ok).toBe(true);
  const token = await issuePasswordToken(db, user.id, "reset", new Date(Date.now() + 60_000));
  const [record] = await db.select().from(authTokens).where(eq(authTokens.userId, user.id));
  expect(record.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  expect(record.tokenHash).not.toBe(token);
  expect(await consumePasswordToken(db, token, "activate", password)).toBe(false);
  const newPassword = "Updated-fixture-password";
  const results = await Promise.all([
    consumePasswordToken(db, token, "reset", newPassword),
    consumePasswordToken(db, token, "reset", newPassword),
  ]);
  expect(results.sort()).toEqual([false, true]);
  expect(await db.select().from(sessions).where(eq(sessions.userId, user.id))).toHaveLength(0);
  expect((await signIn(user.email)).ok).toBe(false);
  expect((await signIn(user.email, newPassword)).ok).toBe(true);
});

it("eşzamanlı giriş sınırı kota aşımını engeller ve süresi dolunca yeniden açılır", async () => {
  const now = new Date();
  const attempt = () => consumeSignInAttempt(db, secret, "test", "account", 3, now);
  expect((await Promise.all(Array.from({ length: 8 }, attempt))).filter(Boolean)).toHaveLength(3);
  expect(await consumeSignInAttempt(db, secret, "test", "account", 3, new Date(now.getTime() + 900_001))).toBe(true);
});
