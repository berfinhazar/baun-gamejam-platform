"use server";

import { and, eq, isNotNull, isNull, or } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { eventRoles, events, trainingAnswers, trainingAssignments, trainingFeedback, trainingMaterials,
  trainingQuestions, trainingSessions, users } from "../../db/schema";
import { pickFile, recordFile, storeDocument, withStoredFiles } from "../delivery/files";
import { DomainError } from "../events/service";
import { getActor } from "../identity/access";

const title = z.string().trim().min(1).max(180);
const body = z.string().trim().min(1).max(6000);
const sessionId = z.uuid();
const noted = z.string().trim().max(1000);

const classroomInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("material"), label: title,
    url: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(2048)]) }),
  z.object({ operation: z.literal("question"), body }),
  z.object({ operation: z.literal("answer"), questionId: z.uuid(), body }),
  z.object({ operation: z.literal("feedback"), rating: z.coerce.number().int().min(1).max(5), comment: noted }),
]);

async function materialScope(userId: string, session: string) {
  const [row] = await getDb().select({ eventId: trainingSessions.eventId }).from(trainingSessions)
    .innerJoin(eventRoles, and(eq(eventRoles.eventId, trainingSessions.eventId), eq(eventRoles.userId, userId), isNull(eventRoles.revokedAt)))
    .leftJoin(trainingAssignments, and(eq(trainingAssignments.sessionId, trainingSessions.id), eq(trainingAssignments.instructorId, userId), eq(trainingAssignments.role, eventRoles.role)))
    .where(and(eq(trainingSessions.id, session), or(eq(eventRoles.role, "organizer"), isNotNull(trainingAssignments.id)))).limit(1);
  if (!row) throw new DomainError("Bu eğitime materyal ekleme yetkin yok.");
  return row.eventId;
}

export async function classroomAction(_: string, data: FormData) {
  const actor = await getActor(await headers());
  const id = sessionId.safeParse(data.get("sessionId"));
  const parsed = classroomInput.safeParse(Object.fromEntries(data));
  if (!actor || !id.success || !parsed.success) return "Oturum ve alanları kontrol et.";
  const input = parsed.data;
  const upload = input.operation === "material" ? pickFile(data.get("file")) : null;
  if (input.operation === "material" && Boolean(upload) === Boolean(input.url)) return "Bir bağlantı ya da bir dosya ekle.";
  try {
    // Dosya, yetki doğrulanmadan taranmaz ve depoya yazılmaz.
    const scope = upload ? await materialScope(actor.userId, id.data) : null;
    await withStoredFiles(async (keep) => {
      const stored = upload && scope ? await keep(storeDocument(upload, scope)) : null;
      await getDb().transaction(async (tx) => {
        const [session] = await tx.select({ id: trainingSessions.id, eventId: trainingSessions.eventId, endsAt: trainingSessions.endsAt }).from(trainingSessions)
          .innerJoin(events, eq(events.id, trainingSessions.eventId)).where(and(eq(trainingSessions.id, id.data), eq(events.status, "published")));
        if (!session) throw new DomainError("Eğitim yayında değil.");
        const roles = await tx.select({ role: eventRoles.role }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
          .where(and(eq(eventRoles.eventId, session.eventId), eq(eventRoles.userId, actor.userId), isNull(eventRoles.revokedAt), eq(users.active, true)));
        const participant = roles.some(({ role }) => role === "participant");
        const assignments = await tx.select({ role: trainingAssignments.role }).from(trainingAssignments)
          .where(and(eq(trainingAssignments.sessionId, session.id), eq(trainingAssignments.instructorId, actor.userId)));
        const staff = roles.some(({ role }) => role === "organizer" || assignments.some((item) => item.role === role));
        const entry = { eventId: session.eventId, sessionId: session.id, authorId: actor.userId };
        if (input.operation === "material" && staff) await tx.insert(trainingMaterials).values({ ...entry, label: input.label,
          ...(stored ? { fileId: await recordFile(tx, stored, session.eventId, actor.userId, "event") } : { url: input.url }) });
        else if (input.operation === "question" && participant) await tx.insert(trainingQuestions).values({ ...entry, body: input.body });
        else if (input.operation === "answer" && staff) {
          const [question] = await tx.select({ id: trainingQuestions.id }).from(trainingQuestions)
            .where(and(eq(trainingQuestions.id, input.questionId), eq(trainingQuestions.sessionId, session.id)));
          if (!question) throw new DomainError("Soru bu eğitime ait değil.");
          await tx.insert(trainingAnswers).values({ eventId: session.eventId, authorId: actor.userId, questionId: question.id, body: input.body });
        } else if (input.operation === "feedback" && participant && session.endsAt <= new Date()) {
          await tx.insert(trainingFeedback).values({ ...entry, rating: input.rating, comment: input.comment })
            .onConflictDoUpdate({ target: [trainingFeedback.sessionId, trainingFeedback.authorId], set: { rating: input.rating, comment: input.comment } });
        } else throw new DomainError("Bu eğitim işlemi için yetkin yok veya oturum henüz tamamlanmadı.");
      });
    });
    revalidatePath(`/panel/egitimler/${id.data}`);
    return "Kayıt tamamlandı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Eğitim kaydı tamamlanamadı.";
  }
}
