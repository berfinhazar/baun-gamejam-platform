import { and, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../../db/client";
import { files, submissionAssets, submissions, trainingAssignments, trainingMaterials } from "../../../../db/schema";
import { privileges } from "../../../../modules/community/rules";
import { streamObject } from "../../../../modules/delivery/storage";
import { getActor } from "../../../../modules/identity/access";
import type { Principal } from "../../../../modules/identity/policy";
import { canSeeSubmission } from "../../../../modules/jam/play";

async function allowed(actor: Principal | null, file: typeof files.$inferSelect) {
  if (file.access === "public") return true;
  if (file.access !== "event") return false;
  const db = getDb();
  if (file.storageKey.startsWith("submission/")) {
    const [row] = await db.select({ id: submissions.id }).from(submissions)
      .leftJoin(submissionAssets, eq(submissionAssets.submissionId, submissions.id))
      .where(or(eq(submissions.coverId, file.id), eq(submissionAssets.fileId, file.id))).limit(1);
    return Boolean(row) && canSeeSubmission(actor, row.id);
  }
  if (!actor) return false;
  const { moderator, participant, member } = privileges(actor, file.eventId);
  if (!file.storageKey.startsWith("material/")) return member;
  if (moderator || participant) return true;
  const roles = actor.roles.filter(({ eventId }) => eventId === file.eventId).map(({ role }) => role)
    .filter((role) => role === "instructor" || role === "assistant");
  if (!roles.length) return false;
  const [assigned] = await db.select({ id: trainingAssignments.id }).from(trainingMaterials)
    .innerJoin(trainingAssignments, eq(trainingAssignments.sessionId, trainingMaterials.sessionId))
    .where(and(eq(trainingMaterials.fileId, file.id), eq(trainingAssignments.instructorId, actor.userId), inArray(trainingAssignments.role, roles))).limit(1);
  return Boolean(assigned);
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const missing = new Response(null, { status: 404 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return missing;
  const [file] = await getDb().select().from(files).where(and(eq(files.id, id.data), eq(files.scanState, "clean")));
  if (!file || file.storageKey.startsWith("discarded/") || !await allowed(await getActor(request.headers), file)) return missing;
  const range = request.headers.get("range");
  if (range && !/^bytes=\d+-\d*$/.test(range)) return new Response(null, { status: 416 });
  const result = await streamObject(file.storageKey, range ?? undefined).catch(() => null);
  if (!result) return new Response(null, { status: range ? 416 : 503 });
  const inline = file.mimeType === "image/webp" || file.mimeType === "video/mp4";
  const headers = new Headers({
    "Content-Type": file.mimeType, "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff",
    "Cache-Control": file.access === "public" ? "public, max-age=86400, immutable" : "private, no-store",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${file.originalName.replace(/[^a-z0-9._-]/gi, "_")}"`,
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  if (result.contentRange) headers.set("Content-Range", result.contentRange);
  if (result.length) headers.set("Content-Length", String(result.length));
  return new Response(result.body, { status: result.contentRange ? 206 : 200, headers });
}
