"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import {
  auditEntries, eventRoles, events, files, mediaAlbums, mediaAssets, mediaComments, mediaLikes, mediaPosts,
  mediaReports, mediaTags, storageQuotas, teamGenerations, teams, users,
} from "../../db/schema";
import { deletePrivateFile } from "../delivery/storage";
import { getActor } from "../identity/access";
import { privileges, visible } from "./rules";
import { upload } from "./upload";

class WallError extends Error {}
const request = z.object({
  eventId: z.uuid(), action: z.enum(["post", "like", "comment", "report", "publish", "hide", "remove", "dismiss"]),
  postId: z.uuid().optional(), commentId: z.uuid().optional(), body: z.string().trim().min(1).max(500).optional(),
  visibility: z.enum(["event", "public"]).optional(), album: z.string().trim().max(64).optional(),
  person: z.union([z.uuid(), z.literal("")]).optional(), team: z.union([z.uuid(), z.literal("")]).optional(),
});

export async function wallAction(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = request.safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Oturumunu ve formu kontrol et.";
  const { eventId, action, postId, commentId, body, visibility, album, person, team } = input.data;
  const { userId } = actor;
  const { moderator, member, contribute } = privileges(actor, eventId);
  if (!member || (action === "post" && !contribute)) return "Bu işlem için yetkin yok.";
  let media: Awaited<ReturnType<typeof upload>> = null;
  try {
    if (action === "post") {
      media = await upload(form.get("file"), eventId);
      if (!media) return "Geçerli bir fotoğraf veya MP4 seç (en fazla 10 MB).";
    }
    const fileData = media;
    await getDb().transaction(async tx => {
      const [event] = await tx.select({ id: events.id }).from(events)
        .where(and(eq(events.id, eventId), eq(events.status, "published"))).for("share");
      if (!event) throw new WallError("Etkinlik kapalı.");
      let resourceId = postId;
      if (action === "post") {
        if (!fileData || !body || !visibility) throw new WallError("Açıklama ve görünürlük gerekli.");
        if (person) {
          const [tag] = await tx.select({ id: users.id }).from(users).innerJoin(eventRoles, eq(users.id, eventRoles.userId))
            .where(and(eq(eventRoles.eventId, eventId), eq(users.id, person), eq(users.active, true),
              inArray(eventRoles.role, ["participant", "organizer"]), isNull(eventRoles.revokedAt)));
          if (!tag) throw new WallError("Kişi bulunamadı.");
        }
        if (team) {
          const [tag] = await tx.select({ id: teams.id }).from(teams).innerJoin(teamGenerations, eq(teamGenerations.id, teams.generationId))
            .where(and(eq(teams.eventId, eventId), eq(teams.id, team), eq(teamGenerations.state, "published")));
          if (!tag) throw new WallError("Takım bulunamadı.");
        }
        let albumId;
        if (album) {
          await tx.insert(mediaAlbums).values({ eventId, name: album, visibility }).onConflictDoNothing();
          const [row] = await tx.select().from(mediaAlbums).where(and(eq(mediaAlbums.eventId, eventId), eq(mediaAlbums.name, album)));
          if (row.visibility !== visibility) throw new WallError("Albümün görünürlüğü farklı. Başka bir ad seç.");
          albumId = row.id;
        }
        const [quota] = await tx.update(storageQuotas).set({ usedBytes: sql`${storageQuotas.usedBytes} + ${fileData.bytes}` })
          .where(and(eq(storageQuotas.eventId, eventId), sql`${storageQuotas.usedBytes} + ${fileData.bytes} <= ${storageQuotas.maxBytes}`))
          .returning({ id: storageQuotas.id });
        if (!quota) throw new WallError("Depolama kotası yetersiz.");
        const [file] = await tx.insert(files).values({ ...fileData, eventId, ownerId: userId, access: "private", scanState: "clean" }).returning();
        const [post] = await tx.insert(mediaPosts).values({ eventId, authorId: userId, visibility, albumId, caption: body, state: "pending" }).returning();
        resourceId = post.id;
        await tx.insert(mediaAssets).values({ eventId, postId: post.id, fileId: file.id, position: 0 });
        if (person) await tx.insert(mediaTags).values({ eventId, postId: post.id, userId: person });
        if (team) await tx.insert(mediaTags).values({ eventId, postId: post.id, teamId: team });
      } else {
        if (!postId) throw new WallError("Gönderi seç.");
        const [post] = await tx.select().from(mediaPosts).where(and(eq(mediaPosts.id, postId), eq(mediaPosts.eventId, eventId))).for("update");
        if (!post || !visible(actor, post)) throw new WallError("Gönderi bulunamadı.");
        const target = and(eq(mediaComments.postId, postId), eq(mediaComments.id, commentId ?? postId), eq(mediaComments.hidden, false));
        if (action === "like") {
          const removed = await tx.delete(mediaLikes).where(and(eq(mediaLikes.postId, postId), eq(mediaLikes.userId, userId))).returning();
          if (!removed.length) await tx.insert(mediaLikes).values({ eventId, postId, userId });
        } else if (action === "comment" && body) {
          await tx.insert(mediaComments).values({ eventId, postId, userId, body });
        } else if (action === "report" && body) {
          if (commentId && !(await tx.select().from(mediaComments).where(target)).length) throw new WallError("Yorum bulunamadı.");
          await tx.insert(mediaReports).values({ eventId, postId, commentId, reporterId: userId, reason: body, status: "open" });
        } else {
          if (!moderator || !["publish", "hide", "remove", "dismiss"].includes(action)) throw new WallError("İşlem geçersiz.");
          if (action === "remove") {
            if (!commentId || !(await tx.update(mediaComments).set({ hidden: true }).where(target).returning()).length)
              throw new WallError("Yorum bulunamadı.");
            resourceId = commentId;
          } else if (action !== "dismiss") {
            await tx.update(mediaPosts).set({ state: action === "publish" ? "published" : "hidden" }).where(eq(mediaPosts.id, postId));
          }
          if (action !== "publish") await tx.update(mediaReports).set({
            status: action === "dismiss" ? "dismissed" : "actioned", moderatorId: userId, resolvedAt: new Date(),
          }).where(and(eq(mediaReports.postId, postId), eq(mediaReports.status, "open"),
            action === "remove" && commentId ? eq(mediaReports.commentId, commentId) : undefined));
        }
      }
      await tx.insert(auditEntries).values({ actorId: userId, eventId, action: "media." + action,
        resourceType: action === "remove" ? "comment" : "post", resourceId });
    });
  } catch (error) {
    if (media) await deletePrivateFile(media.storageKey).catch(() => console.error("Medya temizlenemedi."));
    return error instanceof WallError ? error.message : "İşlem tamamlanamadı. Daha sonra tekrar dene.";
  }
  revalidatePath("/panel/duvar");
  return action === "post" ? "Gönderin moderasyon sırasına alındı." : "Kaydedildi.";
}
