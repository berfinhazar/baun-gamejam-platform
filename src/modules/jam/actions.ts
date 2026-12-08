"use server";

import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, awardCategories, devlogPosts, eventRoles, events, gamePublications, games, jamSettings, jurySelections,
  publicVotes, submissionMembers, submissions, supportRequests, teamMembers, teamTasks, teams, users } from "../../db/schema";
import { DomainError, lockOrganizer } from "../events/service";
import { getActor } from "../identity/access";
import { authSettings } from "../identity/auth";
import { consumeSignInAttempt } from "../identity/rate-limit";

const title = z.string().trim().min(1).max(160);
const content = z.string().trim().min(1).max(6000);
const safeUrl = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(2048)]).optional();
const work = z.discriminatedUnion("task", [
  z.object({ task: z.literal("todo"), title, description: content }),
  z.object({ task: z.literal("progress"), id: z.uuid(), status: z.enum(["open", "in_progress", "done"]) }),
  z.object({ task: z.literal("devlog"), title, body: content }),
  z.object({ task: z.literal("support"), subject: title }),
  z.object({ task: z.literal("profile"), name: title, description: content, githubUrl: safeUrl }),
  z.object({ task: z.literal("submit"), title, description: content, genre: title, engine: title, instructions: content,
    githubUrl: safeUrl, downloadUrl: safeUrl, videoUrl: safeUrl,
  }).refine(({ githubUrl, downloadUrl }) => Boolean(githubUrl || downloadUrl)),
]);

export async function workOnTeam(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const teamId = z.uuid().safeParse(form.get("teamId"));
  const input = work.safeParse(Object.fromEntries(form));
  if (!actor || !teamId.success || !input.success) return "Takım veya form alanları geçersiz.";
  try {
    await getDb().transaction(async (tx) => {
      const [team] = await tx.select().from(teams).where(eq(teams.id, teamId.data)).for("update");
      if (!team) throw new DomainError("Takım bulunamadı.");
      const [member] = await tx.select({ id: teamMembers.id }).from(teamMembers)
        .innerJoin(eventRoles, and(eq(eventRoles.eventId, teamMembers.eventId), eq(eventRoles.userId, teamMembers.userId)))
        .innerJoin(events, eq(events.id, teamMembers.eventId))
        .innerJoin(users, eq(users.id, teamMembers.userId))
        .where(and(eq(teamMembers.teamId, team.id), eq(teamMembers.userId, actor.userId), eq(eventRoles.role, "participant"),
          isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt), isNull(eventRoles.revokedAt), eq(events.status, "published"), eq(users.active, true)))
        .for("update", { of: teamMembers });
      if (!member) throw new DomainError("Bu takımda etkin üyeliğin yok.");
      const scope = { teamId: team.id, eventId: team.eventId };
      const data = input.data;
      if (data.task === "todo") await tx.insert(teamTasks).values({ ...scope, title: data.title, description: data.description, status: "open" });
      if (data.task === "progress") await tx.update(teamTasks).set({ status: data.status }).where(and(eq(teamTasks.id, data.id), eq(teamTasks.teamId, team.id)));
      if (data.task === "devlog") await tx.insert(devlogPosts).values({ ...scope, title: data.title, body: data.body, authorId: actor.userId });
      if (data.task === "support") await tx.insert(supportRequests).values({ ...scope, subject: data.subject, requesterId: actor.userId, status: "open" });
      if (data.task === "profile") await tx.update(teams).set({ name: data.name, description: data.description, githubUrl: data.githubUrl || null }).where(eq(teams.id, team.id));
      if (data.task === "submit") {
        const [jam] = await tx.select().from(jamSettings).where(eq(jamSettings.eventId, team.eventId)).for("update");
        if (!jam || jam.revealAt > new Date() || jam.deadline <= new Date()) throw new DomainError("Yarışma teslim süresi açık değil.");
        let [game] = await tx.select().from(games).where(eq(games.teamId, team.id)).orderBy(games.id).limit(1);
        if (!game) [game] = await tx.insert(games).values({ ...scope, slug: `oyun-${team.id}`, title: data.title }).returning();
        const [locked] = await tx.select({ id: jurySelections.id }).from(jurySelections).where(eq(jurySelections.gameId, game.id));
        if (locked) throw new DomainError("Jüri sürümü kesinleştirilmiş.");
        const [last] = await tx.select({ version: submissions.version }).from(submissions)
          .where(eq(submissions.gameId, game.id)).orderBy(desc(submissions.version)).limit(1);
        const [submission] = await tx.insert(submissions).values({
          eventId: team.eventId, gameId: game.id, version: (last?.version ?? 0) + 1, authorId: actor.userId,
          title: data.title, description: data.description, genre: data.genre, engine: data.engine, instructions: data.instructions,
          githubUrl: data.githubUrl || null, downloadUrl: data.downloadUrl || null, videoUrl: data.videoUrl || null,
        }).returning();
        const roster = await tx.select({ userId: users.id, publicName: users.name, contribution: teamMembers.roleLabel })
          .from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId))
          .where(and(eq(teamMembers.teamId, team.id), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));
        await tx.insert(submissionMembers).values(roster.map((member) => ({
          ...member, eventId: team.eventId, submissionId: submission.id, contribution: member.contribution ?? "Takım üyesi",
        })));
      }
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
