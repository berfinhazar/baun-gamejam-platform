import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "../../db/client";
import {
  applications, eventRoles, juryAssignments, juryReviews, payouts, systemRoles,
  teamMembers, trainingAssignments, users,
} from "../../db/schema";
import { getAuth } from "./auth";
import { canAccess, type Principal, type Resource } from "./policy";

export async function getActor(requestHeaders: Headers) {
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;

  const db = getDb();
  const userId = session.user.id;
  const [[profile], roles, administrators] = await Promise.all([
    db.select({ id: users.id, name: users.name, email: users.email }).from(users)
      .where(and(eq(users.id, userId), eq(users.active, true))).limit(1),
    db.select({ eventId: eventRoles.eventId, role: eventRoles.role }).from(eventRoles)
      .where(and(eq(eventRoles.userId, userId), isNull(eventRoles.revokedAt))),
    db.select({ id: systemRoles.id }).from(systemRoles)
      .where(and(eq(systemRoles.userId, userId), eq(systemRoles.role, "administrator"))).limit(1),
  ]);

  return profile ? { ...profile, userId, roles, systemAdmin: administrators.length === 1 } : null;
}

/**
 * Yalnızca menünün doğru görünmesi içindir, yetki vermez. Herkese açık sayfalar
 * kimlik ayarı ya da veritabanı olmadan da açılabilsin diye hata "oturum yok" sayılır.
 */
export async function hasSession() {
  const requestHeaders = await headers();
  try {
    return await getActor(requestHeaders) !== null;
  } catch {
    return false;
  }
}

type ScopedResource = "application" | "payout" | "jury-review" | "team";

/** Resolves ownership from persisted rows. Callers supply resource identifiers only. */
export async function hasResourceAccess(actor: Principal, kind: ScopedResource, eventId: string, resourceId: string) {
  if (!z.uuid().safeParse(eventId).success || !z.uuid().safeParse(resourceId).success) return false;

  const db = getDb();
  let resource: Resource | undefined;

  if (kind === "application") {
    const [row] = await db.select({ eventId: applications.eventId, ownerId: applications.userId }).from(applications)
      .where(and(eq(applications.id, resourceId), eq(applications.eventId, eventId)));
    if (row) resource = { kind, ...row };
  } else if (kind === "payout") {
    const [row] = await db.select({ eventId: payouts.eventId, ownerId: trainingAssignments.instructorId }).from(payouts)
      .innerJoin(trainingAssignments, eq(trainingAssignments.id, payouts.assignmentId))
      .where(and(eq(payouts.id, resourceId), eq(payouts.eventId, eventId)));
    if (row) resource = { kind, ...row };
  } else if (kind === "jury-review") {
    const [row] = await db.select({
      eventId: juryReviews.eventId, ownerId: juryAssignments.jurorId, finalizedAt: juryReviews.finalizedAt,
    }).from(juryReviews).innerJoin(juryAssignments, eq(juryAssignments.id, juryReviews.assignmentId))
      .where(and(eq(juryReviews.id, resourceId), eq(juryReviews.eventId, eventId)));
    if (row) resource = { kind, eventId: row.eventId, ownerId: row.ownerId, finalized: row.finalizedAt !== null };
  } else {
    const [row] = await db.select({ eventId: teamMembers.eventId }).from(teamMembers)
      .where(and(
        eq(teamMembers.teamId, resourceId), eq(teamMembers.eventId, eventId),
        eq(teamMembers.userId, actor.userId), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt),
      ));
    if (row) resource = { kind, ...row, activeMember: true };
  }

  return resource !== undefined && canAccess(actor, resource);
}
