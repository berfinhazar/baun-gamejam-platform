import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import { auditEntries, eventRoles, events, games, jamSettings, jurySelections, submissionAssets, submissionMembers, submissions,
  submissionTechnologies, teamMembers, teams, users } from "../../db/schema";
import { pickFile, recordFile, storeBytes, storeImage, withStoredFiles, type StoredFile } from "../delivery/files";
import { DomainError } from "../events/service";
import { openPackage, PackageError } from "./package";

const line = z.string().trim().min(1).max(160);
const text = z.string().trim().min(1).max(6000);
const link = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(2048)]).default("");

export const submissionInput = z.object({
  title: line, description: text, genre: line, engine: line, instructions: text,
  githubUrl: link, downloadUrl: link, videoUrl: link,
  technologies: z.string().max(600).default("").transform((value) =>
    [...new Map(value.split(",").map((item) => item.trim()).filter(Boolean).map((item) => [item.toLocaleLowerCase("tr"), item])).values()])
    .pipe(z.array(z.string().max(40)).max(12)),
});

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export async function lockMember(tx: Transaction, teamId: string, userId: string) {
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId)).for("update");
  if (!team) throw new DomainError("Takım bulunamadı.");
  const [member] = await tx.select({ id: teamMembers.id }).from(teamMembers)
    .innerJoin(eventRoles, and(eq(eventRoles.eventId, teamMembers.eventId), eq(eventRoles.userId, teamMembers.userId)))
    .innerJoin(events, eq(events.id, teamMembers.eventId)).innerJoin(users, eq(users.id, teamMembers.userId))
    .where(and(eq(teamMembers.teamId, team.id), eq(teamMembers.userId, userId), eq(eventRoles.role, "participant"),
      isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt), isNull(eventRoles.revokedAt), eq(events.status, "published"), eq(users.active, true)))
    .for("update", { of: teamMembers });
  if (!member) throw new DomainError("Bu takımda etkin üyeliğin yok.");
  return team;
}

async function openJam(tx: Transaction, eventId: string) {
  const [jam] = await tx.select().from(jamSettings).where(eq(jamSettings.eventId, eventId)).for("update");
  const now = new Date();
  if (!jam || jam.revealAt > now || jam.deadline <= now) throw new DomainError("Yarışma teslim süresi açık değil.");
}

/** Dosyalar işlem dışında yüklenir; üyelik ve son tarih hem önce hem yazarken denetlenir. */
export async function submitGame(actorId: string, teamId: string, form: FormData) {
  const input = submissionInput.safeParse(Object.fromEntries([...form].filter(([, value]) => typeof value === "string")));
  if (!input.success) throw new DomainError("Oyun bilgilerini kontrol et. Bağlantılar https ile başlamalı.");
  const { technologies, githubUrl, downloadUrl, videoUrl, ...details } = input.data;
  const archive = pickFile(form.get("package"));
  const cover = pickFile(form.get("cover"));
  const shots = form.getAll("screenshots").flatMap((entry) => pickFile(entry) ?? []);
  if (shots.length > 5) throw new DomainError("En fazla 5 ekran görüntüsü ekle.");
  if (!archive && !githubUrl && !downloadUrl) throw new DomainError("Oyun paketi, GitHub veya indirme bağlantısı ekle.");

  const db = getDb();
  const { eventId } = await db.transaction(async (tx) => {
    const team = await lockMember(tx, teamId, actorId);
    await openJam(tx, team.eventId);
    return team;
  });

  return withStoredFiles(async (keep) => {
    let artifact: StoredFile | undefined;
    if (archive) {
      const bytes = Buffer.from(await archive.arrayBuffer());
      try { openPackage(bytes); } catch (error) {
        throw error instanceof PackageError ? new DomainError(error.message) : error;
      }
      artifact = await keep(storeBytes(bytes, { eventId, folder: "games", extension: "zip", mimeType: "application/zip", name: "oyun" }));
    }
    const image = cover && await keep(storeImage(cover, eventId, "submission", "kapak"));
    const screenshots: StoredFile[] = [];
    for (const shot of shots) screenshots.push(await keep(storeImage(shot, eventId, "submission", "ekran")));

    return db.transaction(async (tx) => {
      const team = await lockMember(tx, teamId, actorId);
      await openJam(tx, eventId);
      const scope = { eventId, teamId };
      let [game] = await tx.select().from(games).where(eq(games.teamId, teamId)).orderBy(games.id).limit(1);
      if (!game) [game] = await tx.insert(games).values({ ...scope, slug: `oyun-${team.id}`, title: details.title }).returning();
      const [locked] = await tx.select({ id: jurySelections.id }).from(jurySelections).where(eq(jurySelections.gameId, game.id));
      if (locked) throw new DomainError("Jüri sürümü kesinleştirilmiş.");
      const [last] = await tx.select({ version: submissions.version }).from(submissions)
        .where(eq(submissions.gameId, game.id)).orderBy(desc(submissions.version)).limit(1);
      const [submission] = await tx.insert(submissions).values({
        ...details, eventId, gameId: game.id, version: (last?.version ?? 0) + 1, authorId: actorId,
        githubUrl: githubUrl || null, downloadUrl: downloadUrl || null, videoUrl: videoUrl || null,
        coverId: image ? await recordFile(tx, image, eventId, actorId, "event") : null,
        artifactId: artifact ? await recordFile(tx, artifact, eventId, actorId, "games") : null,
      }).returning();
      for (const [position, shot] of screenshots.entries()) {
        await tx.insert(submissionAssets).values({ eventId, submissionId: submission.id, kind: "screenshot", position,
          fileId: await recordFile(tx, shot, eventId, actorId, "event") });
      }
      if (technologies.length) await tx.insert(submissionTechnologies).values(technologies.map((name) => ({ eventId, submissionId: submission.id, name })));
      const roster = await tx.select({ userId: users.id, publicName: users.name, contribution: teamMembers.roleLabel })
        .from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId))
        .where(and(eq(teamMembers.teamId, teamId), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));
      await tx.insert(submissionMembers).values(roster.map((member) => {
        const role = form.get(`role.${member.userId}`);
        const contribution = (typeof role === "string" && role.trim().slice(0, 100)) || member.contribution || "Takım üyesi";
        return { ...member, eventId, submissionId: submission.id, contribution };
      }));
      await tx.insert(auditEntries).values({ eventId, actorId, action: "game.submit", resourceType: "submission", resourceId: submission.id });
      return submission;
    });
  });
}
