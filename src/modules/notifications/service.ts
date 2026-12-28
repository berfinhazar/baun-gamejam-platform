import { and, eq, inArray, isNull } from "drizzle-orm";
import type { getDb } from "../../db/client";
import { eventRoles, notifications, users } from "../../db/schema";

export type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
export type Role = typeof eventRoles.$inferSelect.role;

export async function membersWithRoles(tx: Transaction, eventId: string, roles: Role[]) {
  if (!roles.length) return [];
  return tx.selectDistinct({ id: users.id, email: users.email, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
    .where(and(eq(eventRoles.eventId, eventId), inArray(eventRoles.role, roles), isNull(eventRoles.revokedAt), eq(users.active, true)));
}

export async function notify(tx: Transaction, eventId: string, userIds: string[], kind: string, body: string, visibleAt = new Date()) {
  const recipients = [...new Set(userIds)];
  if (recipients.length) await tx.insert(notifications).values(recipients.map((userId) => ({ eventId, userId, kind, body: body.slice(0, 1000), visibleAt })));
}
