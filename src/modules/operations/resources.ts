import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import {
  auditEntries, cateringPlans, eventRoles, inventoryAllocations, inventoryItems, organizerTasks, teamGenerations, teams, users,
  workspaceAllocations, workspaces,
} from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { notify, type Transaction } from "../notifications/service";

const label = z.string().trim().min(1).max(180);
const note = z.string().trim().max(1000);
const moment = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const amount = z.coerce.number().int().positive().max(100_000);

export const resources = z.discriminatedUnion("task", [
  z.object({ task: z.literal("item"), name: label, quantity: z.coerce.number().int().min(0).max(100_000), description: note }),
  z.object({ task: z.literal("lend"), inventoryId: z.uuid(), teamId: z.uuid(), quantity: amount }),
  z.object({ task: z.literal("return"), allocationId: z.uuid() }),
  z.object({ task: z.literal("workspace"), name: label, location: label, capacity: amount }),
  z.object({ task: z.literal("book"), workspaceId: z.uuid(), teamId: z.uuid(), startsAt: moment, endsAt: moment }),
  z.object({ task: z.literal("unbook"), allocationId: z.uuid() }),
  z.object({ task: z.literal("catering"), label, scheduledAt: moment, servings: amount, notes: note }),
  z.object({ task: z.literal("todo"), title: label, description: note, assignedTo: z.uuid(), dueAt: z.union([z.literal("").transform(() => null), moment]) }),
  z.object({ task: z.literal("todo-state"), todoId: z.uuid(), state: z.enum(["open", "in_progress", "done"]) }),
]);

async function requireTeam(tx: Transaction, eventId: string, teamId: string) {
  const [team] = await tx.select({ name: teams.name }).from(teams).innerJoin(teamGenerations, eq(teamGenerations.id, teams.generationId))
    .where(and(eq(teams.id, teamId), eq(teams.eventId, eventId), eq(teamGenerations.state, "published")));
  if (!team) throw new DomainError("Takım yayında değil.");
  return team;
}

/** lockOrganizer etkinlik satırını kilitler. Stok ve salon denetimleri bu yüzden eş zamanlı isteklerde sırayla yapılır. */
export async function manageResource(actorId: string, eventId: string, input: z.infer<typeof resources>) {
  await getDb().transaction(async (tx) => {
    const event = await lockOrganizer(tx, eventId, actorId);
    if (event.status === "archived") throw new DomainError("Arşivdeki etkinlik değiştirilemez.");
    let reason = "";
    if (input.task === "item") {
      const { name, quantity, description } = input;
      const [{ out }] = await tx.select({ out: sql<number>`coalesce(sum(${inventoryAllocations.quantity}), 0)::int` }).from(inventoryAllocations)
        .innerJoin(inventoryItems, eq(inventoryItems.id, inventoryAllocations.inventoryId))
        .where(and(eq(inventoryItems.eventId, eventId), eq(inventoryItems.name, name), isNull(inventoryAllocations.returnedAt)));
      if (quantity < out) throw new DomainError(`${out} adet takımlarda. Toplam bundan az olamaz.`);
      await tx.insert(inventoryItems).values({ eventId, name, quantity, description })
        .onConflictDoUpdate({ target: [inventoryItems.eventId, inventoryItems.name], set: { quantity, description } });
      reason = `${name} · ${quantity}`;
    } else if (input.task === "lend") {
      const team = await requireTeam(tx, eventId, input.teamId);
      const [item] = await tx.select().from(inventoryItems).where(and(eq(inventoryItems.id, input.inventoryId), eq(inventoryItems.eventId, eventId)));
      if (!item) throw new DomainError("Envanter kaydı bulunamadı.");
      const [{ out }] = await tx.select({ out: sql<number>`coalesce(sum(${inventoryAllocations.quantity}), 0)::int` }).from(inventoryAllocations)
        .where(and(eq(inventoryAllocations.inventoryId, item.id), isNull(inventoryAllocations.returnedAt)));
      if (out + input.quantity > item.quantity) throw new DomainError(`Yeterli stok yok. Kalan ${item.quantity - out}.`);
      await tx.insert(inventoryAllocations).values({ eventId, inventoryId: item.id, teamId: input.teamId, quantity: input.quantity });
      reason = `${input.quantity} ${item.name} · ${team.name}`;
    } else if (input.task === "return") {
      const [row] = await tx.update(inventoryAllocations).set({ returnedAt: new Date() }).where(and(eq(inventoryAllocations.id, input.allocationId),
        eq(inventoryAllocations.eventId, eventId), isNull(inventoryAllocations.returnedAt))).returning({ id: inventoryAllocations.id });
      if (!row) throw new DomainError("Açık zimmet bulunamadı.");
    } else if (input.task === "workspace") {
      const { name, location, capacity } = input;
      await tx.insert(workspaces).values({ eventId, name, location, capacity })
        .onConflictDoUpdate({ target: [workspaces.eventId, workspaces.name], set: { location, capacity } });
      reason = `${name} · ${capacity} kişi`;
    } else if (input.task === "book") {
      const { workspaceId, teamId, startsAt, endsAt } = input;
      if (endsAt <= startsAt) throw new DomainError("Bitiş başlangıçtan sonra olmalıdır.");
      const team = await requireTeam(tx, eventId, teamId);
      const [space] = await tx.select().from(workspaces).where(and(eq(workspaces.id, workspaceId), eq(workspaces.eventId, eventId)));
      if (!space) throw new DomainError("Çalışma alanı bulunamadı.");
      // Alan kapasitesi, aynı saatteki takımların toplam üye sayısıyla karşılaştırılır.
      const result = await tx.execute(sql`
        with overlapping as (
          select ${teamId}::uuid as team_id
          union select a.team_id from workspace_allocations a
            where a.workspace_id = ${workspaceId} and a.starts_at < ${endsAt.toISOString()}::timestamptz and a.ends_at > ${startsAt.toISOString()}::timestamptz
        ) select count(*)::int as people from team_members m join overlapping o on o.team_id = m.team_id where m.joined_at is not null and m.left_at is null`);
      const { people } = (result as unknown as { rows: { people: number }[] }).rows[0];
      if (people > space.capacity) throw new DomainError(`${space.name} ${space.capacity} kişilik. Bu saatte ${people} kişi olurdu.`);
      const [clash] = await tx.select({ id: workspaceAllocations.id }).from(workspaceAllocations).where(and(eq(workspaceAllocations.teamId, teamId),
        lt(workspaceAllocations.startsAt, endsAt), gt(workspaceAllocations.endsAt, startsAt))).limit(1);
      if (clash) throw new DomainError(`${team.name} bu saatte başka bir alanda.`);
      await tx.insert(workspaceAllocations).values({ eventId, workspaceId, teamId, startsAt, endsAt });
      reason = `${space.name} · ${team.name}`;
    } else if (input.task === "unbook") {
      const [row] = await tx.delete(workspaceAllocations).where(and(eq(workspaceAllocations.id, input.allocationId), eq(workspaceAllocations.eventId, eventId)))
        .returning({ id: workspaceAllocations.id });
      if (!row) throw new DomainError("Alan kaydı bulunamadı.");
    } else if (input.task === "catering") {
      await tx.insert(cateringPlans).values({ eventId, label: input.label, scheduledAt: input.scheduledAt, servings: input.servings, notes: input.notes });
      reason = `${input.label} · ${input.servings} kişilik`;
    } else if (input.task === "todo") {
      const [assignee] = await tx.select({ id: users.id }).from(users).innerJoin(eventRoles, eq(eventRoles.userId, users.id))
        .where(and(eq(users.id, input.assignedTo), eq(users.active, true), eq(eventRoles.eventId, eventId), eq(eventRoles.role, "organizer"), isNull(eventRoles.revokedAt)));
      if (!assignee) throw new DomainError("Görev bu etkinliğin organizatörüne atanabilir.");
      await tx.insert(organizerTasks).values({ eventId, assignedTo: assignee.id, title: input.title, description: input.description, dueAt: input.dueAt, state: "open" });
      if (assignee.id !== actorId) await notify(tx, eventId, [assignee.id], "task.assigned", `Yeni görev: ${input.title}\n${input.description}`);
      reason = input.title;
    } else {
      const [row] = await tx.update(organizerTasks).set({ state: input.state }).where(and(eq(organizerTasks.id, input.todoId), eq(organizerTasks.eventId, eventId)))
        .returning({ title: organizerTasks.title });
      if (!row) throw new DomainError("Görev bulunamadı.");
      reason = `${row.title} · ${input.state}`;
    }
    await tx.insert(auditEntries).values({ eventId, actorId, action: `resource.${input.task}`, resourceType: "resource", resourceId: eventId, reason });
  });
}
