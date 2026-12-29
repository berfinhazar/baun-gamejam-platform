import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import { applications, auditEntries, eventRoles, teamChanges, teamGenerations, teamMembers, teams, users } from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { notify } from "../notifications/service";

export const change = z.object({
  eventId: z.uuid(), userId: z.uuid(), teamId: z.union([z.literal(""), z.uuid()]), reason: z.string().trim().min(5).max(500),
});

export async function changeMembership(actorId: string, { eventId, userId, teamId, reason }: z.infer<typeof change>) {
  await getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.status !== "published") throw new DomainError("Etkinlik yayında olmalıdır.");
    const [member] = await tx.select({ name: users.name }).from(users).innerJoin(eventRoles, eq(eventRoles.userId, users.id))
      .where(and(eq(users.id, userId), eq(users.active, true), eq(eventRoles.eventId, eventId), eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt)));
    if (!member) throw new DomainError("Etkin katılımcı bulunamadı.");
    const [current] = await tx.select().from(teamMembers).where(and(eq(teamMembers.eventId, eventId), eq(teamMembers.userId, userId),
      isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt))).for("update");
    if ((current?.teamId ?? "") === teamId) throw new DomainError("Katılımcı zaten bu durumda.");

    const now = new Date();
    if (current) await tx.update(teamMembers).set({ leftAt: now }).where(eq(teamMembers.id, current.id));
    if (teamId) {
      const [target] = await tx.select({ id: teams.id }).from(teams).innerJoin(teamGenerations, eq(teamGenerations.id, teams.generationId))
        .where(and(eq(teams.id, teamId), eq(teams.eventId, eventId), eq(teamGenerations.state, "published")));
      if (!target) throw new DomainError("Takım yayında değil.");
      const [application] = current ? [current] : await tx.select({ categoryId: applications.categoryId }).from(applications)
        .where(and(eq(applications.eventId, eventId), eq(applications.userId, userId)));
      if (!application) throw new DomainError("Katılımcının kategorisi bulunamadı.");
      await tx.insert(teamMembers).values({ eventId, teamId, userId, categoryId: application.categoryId, joinedAt: now });
    }
    const action = !teamId ? "leave" as const : current ? "move" as const : "join" as const;
    await tx.insert(teamChanges).values({ eventId, teamId: teamId || current.teamId, userId, actorId, action, reason });
    await tx.insert(auditEntries).values({ eventId, actorId, action: `team.${action}`, resourceType: "user", resourceId: userId, reason });
    await notify(tx, eventId, [userId], "team.changed", teamId ? "Takımın değişti\nYeni takımının çalışma alanı panelde açıldı." : "Takım üyeliğin sona erdi\nSorun varsa organizatöre yaz.");
  });
}
