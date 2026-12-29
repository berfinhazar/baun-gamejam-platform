import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { accounts, authTokens, eventRoles, events, outboxMessages, users } from "../../db/schema";
import { seal } from "../delivery/secrets";
import { issuePasswordToken } from "./credentials";

const lifetime = 30 * 60_000;

/**
 * Sıfırlama bağlantısını e-posta kuyruğuna yazar. Sonuç çağırana hesabın var olup
 * olmadığını söylemek için kullanılmamalıdır; uç nokta her durumda aynı yanıtı verir.
 */
export async function queuePasswordReset<TResult extends PgQueryResultHKT>(
  db: PgDatabase<TResult>, email: string, origin: string, now = new Date(),
) {
  return db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id, email: users.email }).from(users)
      .innerJoin(accounts, and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential")))
      .where(and(eq(users.email, email), eq(users.active, true))).for("update", { of: users });
    if (!user) return false;

    // Kuyruk kaydı bir etkinliğe bağlıdır. Rolü olmayan yönetici için son etkinlik kullanılır.
    const [scope] = await tx.select({ id: events.id }).from(events)
      .leftJoin(eventRoles, and(eq(eventRoles.eventId, events.id), eq(eventRoles.userId, user.id), isNull(eventRoles.revokedAt)))
      .orderBy(desc(sql`${eventRoles.id} is not null`), desc(events.createdAt)).limit(1);
    if (!scope) return false;

    // Yeni istek, henüz kullanılmamış önceki sıfırlama bağlantılarını geçersiz kılar.
    await tx.update(authTokens).set({ consumedAt: now }).where(and(eq(authTokens.userId, user.id),
      eq(authTokens.purpose, "reset"), isNull(authTokens.consumedAt), gt(authTokens.expiresAt, now)));
    const token = await issuePasswordToken(tx, user.id, "reset", new Date(now.getTime() + lifetime));
    const link = new URL("/baglanti", origin);
    link.searchParams.set("purpose", "reset");
    link.searchParams.set("token", token);
    await tx.insert(outboxMessages).values({
      eventId: scope.id, recipient: user.email, kind: "account.password_reset", state: "pending",
      dedupeKey: `reset:${user.id}:${now.getTime()}`,
      payload: { subject: "BAÜN Game Jam parola sıfırlama", ciphertext: seal(
        `Parolanı yenilemek için bağlantıyı aç: ${link}\n\nBağlantı 30 dakika geçerlidir ve bir kez kullanılır. Bu isteği sen yapmadıysan mesajı yok say, parolan değişmez.`, "outbox") },
    });
    return true;
  });
}
