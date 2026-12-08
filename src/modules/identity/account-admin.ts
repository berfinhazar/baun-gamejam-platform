import { asc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../db/client";
import { auditEntries, sessions, systemRoles, users } from "../../db/schema";

export async function setAccountActive(actorId: string, userId: string, active: boolean) {
  if (actorId === userId) return false;

  return getDb().transaction(async (tx) => {
    const locked = await tx.select({ id: users.id, active: users.active }).from(users)
      .where(inArray(users.id, [actorId, userId])).orderBy(asc(users.id)).for("update");
    if (locked.length !== 2 || !locked.find(({ id }) => id === actorId)?.active) return false;

    const [administrator] = await tx.select({ id: systemRoles.id }).from(systemRoles)
      .where(eq(systemRoles.userId, actorId)).limit(1);
    if (!administrator) return false;

    const [target] = await tx.update(users).set({ active, updatedAt: new Date() })
      .where(eq(users.id, userId)).returning({ id: users.id });

    if (!target) return false;

    if (!active) await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.insert(auditEntries).values({
      actorId, action: active ? "account.activate" : "account.deactivate", resourceType: "user", resourceId: userId,
    });

    return true;
  });
}
