import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../../db/client";
import { applications, departments, files } from "../../../../db/schema";
import { privateDownload } from "../../../../modules/delivery/storage";
import { getActor } from "../../../../modules/identity/access";
import { canAccess } from "../../../../modules/identity/policy";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request.headers);
  if (!actor) return new Response(null, { status: 401 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404 });
  const [record] = await getDb().select({ eventId: applications.eventId, key: files.storageKey,
    name: applications.fullName, program: departments.name, classYear: applications.classYear, gpa: applications.extractedGpa }).from(applications)
    .innerJoin(files, eq(files.id, applications.transcriptId))
    .innerJoin(departments, eq(departments.id, applications.departmentId))
    .where(and(eq(applications.id, id.data), eq(files.scanState, "clean"), eq(files.access, "private")));
  if (!record || record.key.startsWith("discarded/") || !canAccess(actor, { kind: "event", eventId: record.eventId })) return new Response(null, { status: 404 });
  if (record.key.startsWith("demo-transcripts/")) {
    const { demoEnabled } = await import("../../../../modules/identity/demo");
    if (!demoEnabled()) return new Response(null, { status: 404 });
    const { applicantDocument, demoDocument, isDemoVariant } = await import("../../../../modules/admissions/demo-document");
    const variant = record.key.split("/")[1];
    const document = variant === "aday" && record.gpa !== null
      ? await applicantDocument({ ...record, gpa: Number(record.gpa).toFixed(2) })
      : await demoDocument(isDemoVariant(variant) ? variant : "a");
    return new Response(new Uint8Array(document), { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=demo.pdf", "Cache-Control": "private, no-store",
    } });
  }
  try {
    return new Response(null, { status: 303, headers: { Location: await privateDownload(record.key), "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
