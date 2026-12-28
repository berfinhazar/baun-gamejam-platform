"use server";

import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, awardCategories, devlogPosts, events, gamePublications, jamSettings, jurySelections,
  publicVotes, submissions, supportMessages, supportRequests, teamMembers, teamTasks, teams } from "../../db/schema";
import { pickFile, recordFile, storeImage, withStoredFiles } from "../delivery/files";
import { localized } from "../events/time";
import { DomainError, lockOrganizer } from "../events/service";
import { getActor } from "../identity/access";
import { authSettings } from "../identity/auth";
import { consumeSignInAttempt } from "../identity/rate-limit";
import { lockMember } from "./submit";
import { notifySupportStaff } from "./support-notices";

const title = z.string().trim().min(1).max(160);
const content = z.string().trim().min(1).max(6000);
const safeUrl = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(2048)]).optional();
const optionalId = z.union([z.literal(""), z.uuid()]).optional();
const work = z.discriminatedUnion("task", [
  z.object({ task: z.literal("todo"), title, description: content, assignedTo: optionalId, dueAt: z.union([z.literal(""), z.iso.datetime()]).optional() }),
  z.object({ task: z.literal("progress"), id: z.uuid(), status: z.enum(["open", "in_progress", "done"]), assignedTo: optionalId }),
  z.object({ task: z.literal("devlog"), title, body: content }),
  z.object({ task: z.literal("support"), subject: title, body: content }),
  z.object({ task: z.literal("support-reply"), id: z.uuid(), body: content }),
  z.object({ task: z.literal("profile"), name: title, description: content, githubUrl: safeUrl }),
]);

export async function workOnTeam(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const teamId = z.uuid().safeParse(form.get("teamId"));
  if (!actor || !teamId.success) return "Takım veya oturum geçersiz.";
  const [scope] = await getDb().select({ timezone: events.timezone }).from(teams).innerJoin(events, eq(events.id, teams.eventId)).where(eq(teams.id, teamId.data));
  const input = work.safeParse(localized(form, scope?.timezone));
  if (!input.success) return "Form alanlarını kontrol et.";
  const data = input.data;
  try {
    const { eventId } = await getDb().transaction((tx) => lockMember(tx, teamId.data, actor.userId));
    await withStoredFiles(async (keep) => {
      const file = data.task === "profile" ? pickFile(form.get("logo")) : null;
      const logo = file && await keep(storeImage(file, eventId, "team", "logo"));
      await getDb().transaction(async (tx) => {
        const team = await lockMember(tx, teamId.data, actor.userId);
        const scope = { teamId: team.id, eventId: team.eventId };
        const assignee = "assignedTo" in data && data.assignedTo ? data.assignedTo : null;
        if (assignee) {
          const [mate] = await tx.select({ id: teamMembers.id }).from(teamMembers).where(and(eq(teamMembers.teamId, team.id),
            eq(teamMembers.userId, assignee), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));
          if (!mate) throw new DomainError("Görev yalnız takım üyesine atanabilir.");
        }
        if (data.task === "todo") {
          await tx.insert(teamTasks).values({ ...scope, title: data.title, description: data.description, status: "open",
            assignedTo: assignee, dueAt: data.dueAt ? new Date(data.dueAt) : null });
        } else if (data.task === "progress") {
          await tx.update(teamTasks).set({ status: data.status, assignedTo: assignee }).where(and(eq(teamTasks.id, data.id), eq(teamTasks.teamId, team.id)));
        } else if (data.task === "devlog") {
          await tx.insert(devlogPosts).values({ ...scope, title: data.title, body: data.body, authorId: actor.userId });
        } else if (data.task === "support") {
          const [request] = await tx.insert(supportRequests).values({ ...scope, subject: data.subject, requesterId: actor.userId, status: "open" }).returning();
          await tx.insert(supportMessages).values({ eventId: team.eventId, requestId: request.id, authorId: actor.userId, body: data.body });
          await notifySupportStaff(tx, team.eventId, `${team.name} destek istedi: ${data.subject}`);
        } else if (data.task === "support-reply") {
          const [request] = await tx.select().from(supportRequests).where(and(eq(supportRequests.id, data.id), eq(supportRequests.teamId, team.id))).for("update");
          if (!request) throw new DomainError("Destek talebi bulunamadı.");
          await tx.insert(supportMessages).values({ eventId: team.eventId, requestId: request.id, authorId: actor.userId, body: data.body });
          if (request.status === "resolved") await tx.update(supportRequests).set({ status: "open" }).where(eq(supportRequests.id, request.id));
          await notifySupportStaff(tx, team.eventId, `${team.name} destek talebine yazdı: ${request.subject}`, request.responderId);
        } else {
          await tx.update(teams).set({ name: data.name, description: data.description, githubUrl: data.githubUrl || null,
            ...(logo ? { logoId: await recordFile(tx, logo, team.eventId, actor.userId, "event") } : {}) }).where(eq(teams.id, team.id));
        }
      });
    });
    revalidatePath(`/panel/takim/${teamId.data}`);
    return "İşlem kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "İşlem kaydedilemedi.";
  }
}

export async function publishGame(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({ eventId: z.uuid(), submissionId: z.uuid(), operation: z.enum(["select", "publish"]) }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Teslim geçersiz.";
  const { eventId, submissionId, operation } = input.data;
  try {
    await getDb().transaction(async (tx) => {
      const event = await lockOrganizer(tx, eventId, actor.userId);
      if (event.status !== "published") throw new DomainError("Etkinlik yayında değil.");
      const [submission] = await tx.select().from(submissions).where(and(eq(submissions.id, submissionId), eq(submissions.eventId, eventId)));
      if (!submission) throw new DomainError("Teslim bulunamadı.");
      const [jam] = await tx.select().from(jamSettings).where(eq(jamSettings.eventId, eventId)).for("update");
      if (!jam || jam.deadline > new Date()) throw new DomainError("Jüri sürümü ancak teslim süresi bitince kesinleştirilir.");
      const [selection] = await tx.select().from(jurySelections).where(eq(jurySelections.gameId, submission.gameId));
      if (operation === "select") {
        if (selection) throw new DomainError("Bu oyunun jüri sürümü zaten kesinleştirilmiş.");
        await tx.insert(jurySelections).values({ eventId, submissionId, gameId: submission.gameId, selectedBy: actor.userId });
      } else {
        if (selection?.submissionId !== submissionId) throw new DomainError("Yalnız kesinleştirilen sürüm yayınlanabilir.");
        await tx.insert(gamePublications).values({
          eventId, submissionId, gameId: submission.gameId, approvedBy: actor.userId, publishedAt: new Date(),
        }).onConflictDoNothing();
      }
      await tx.insert(auditEntries).values({ eventId, actorId: actor.userId, action: `game.${operation}`, resourceType: "submission", resourceId: submissionId });
    });
    revalidatePath(`/panel/etkinlikler/${eventId}/teslimler`);
    return "Teslim durumu kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Teslim güncellenemedi.";
  }
}

export async function vote(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({ awardId: z.uuid(), gameId: z.uuid() }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Oy vermek için giriş yap.";
  const db = getDb();
  try {
    if (!await consumeSignInAttempt(db, authSettings().secret, "public-vote", actor.userId, 30)) return "Çok fazla deneme.";
    return await db.transaction(async (tx) => {
      const [award] = await tx.select({ eventId: awardCategories.eventId, start: awardCategories.publicVoteStartsAt,
        end: awardCategories.publicVoteEndsAt, publishedAt: gamePublications.publishedAt }).from(awardCategories)
        .innerJoin(gamePublications, eq(gamePublications.eventId, awardCategories.eventId))
        .innerJoin(events, eq(events.id, awardCategories.eventId))
        .where(and(eq(awardCategories.id, input.data.awardId), eq(awardCategories.kind, "public_vote"),
          eq(gamePublications.gameId, input.data.gameId), eq(events.status, "published"))).for("update", { of: awardCategories });
      const now = new Date();
      if (!award?.start || !award.end || award.start > now || award.end <= now || award.publishedAt > now) {
        return "Bu oyun için oylama açık değil.";
      }
      const [row] = await tx.insert(publicVotes).values({ ...input.data, eventId: award.eventId, userId: actor.userId })
        .onConflictDoNothing().returning();
      return row ? "Oyun kaydedildi." : "Bu kategoride daha önce oy verdin.";
    });
  } catch {
    return "Oy kaydedilemedi.";
  }
}
