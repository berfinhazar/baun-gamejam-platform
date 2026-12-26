import { GetObjectCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../../db/client";
import { events, files, mediaAssets, mediaPosts } from "../../../../db/schema";
import { getActor } from "../../../../modules/identity/access";
import { visible } from "../../../../modules/community/rules";
import { storage } from "../../../../modules/delivery/storage";

export async function GET(request: Request) {
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  const missing = new Response(null, { status: 404 });
  if (!id.success) return missing;
  const [row] = await getDb().select({ post: mediaPosts, file: files }).from(mediaAssets)
    .innerJoin(mediaPosts, eq(mediaPosts.id, mediaAssets.postId)).innerJoin(files, eq(files.id, mediaAssets.fileId))
    .innerJoin(events, eq(events.id, mediaAssets.eventId))
    .where(and(eq(events.status, "published"), eq(mediaAssets.id, id.data), eq(files.scanState, "clean")));
  if (!row || !visible(await getActor(request.headers), row.post) ||
      !row.file.storageKey.startsWith("media/" + row.post.eventId + "/") ||
      !["video/mp4", "image/webp"].includes(row.file.mimeType)) return missing;
  const range = request.headers.get("range");
  if (range && !/^bytes=\d+-\d*$/.test(range)) return new Response(null, { status: 416 });
  const { client, bucket } = storage();
  const result = await client.send(new GetObjectCommand({
    Bucket: bucket, Key: row.file.storageKey, Range: range ?? undefined,
  })).catch(() => null);
  if (!result?.Body) return new Response(null, { status: range ? 416 : 503 });
  const headers = new Headers({ "Content-Type": row.file.mimeType, "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" });
  if (result.ContentRange) headers.set("Content-Range", result.ContentRange);
  if (result.ContentLength) headers.set("Content-Length", String(result.ContentLength));
  return new Response(result.Body.transformToWebStream(), { status: result.ContentRange ? 206 : 200, headers });
}
