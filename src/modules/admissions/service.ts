import { demoEnabled } from "../identity/demo";
import { extractGpa } from "./transcript";
import { identifyDemoDocument } from "./demo-document";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { applicationAnswers, applications, candidateReviews, authTokens, events, files, outboxMessages, storageQuotas, studentEmailDomains, studentIdentities } from "../../db/schema";
import { seal, studentHash } from "../delivery/secrets";
import { deletePrivateFile, putPrivatePdf, scanPrivateFile, verifyPdf } from "../delivery/storage";
import { baseApplicationKeys, DomainError } from "../events/service";
import { fieldsInput, formOptions, openForm, customAnswer } from "./form";
import type { z } from "zod";

function digest(eventId: string, email: string, code: string) {
  return createHash("sha256").update(eventId).update("\0").update(email).update("\0").update(code).digest("hex");
}

export async function queueStudentCode(eventId: string, email: string) {
  const db = getDb();
  if (demoEnabled() && !email.endsWith("@students.gamejam.example.test")) return;
  const domain = email.slice(email.lastIndexOf("@") + 1);
  const [allowed] = await db.select({ id: studentEmailDomains.id }).from(studentEmailDomains)
    .where(and(eq(studentEmailDomains.domain, domain), eq(studentEmailDomains.active, true)));
  if (!allowed || !await openForm(db, eventId)) return;
  const code = randomBytes(6).toString("hex").toUpperCase();
  const hash = digest(eventId, email, code);
  const ciphertext = seal(`Başvuru doğrulama kodun: ${code}\nKod 15 dakika geçerlidir.`, "outbox");
  await db.transaction(async (tx) => {
    await tx.insert(authTokens).values({ email, tokenHash: hash, purpose: "applicant_access", expiresAt: new Date(Date.now() + 900_000) });
    if (demoEnabled()) return;
    await tx.insert(outboxMessages).values({
      eventId, recipient: email, kind: "application.verify", dedupeKey: hash, state: "pending",
      payload: { subject: "BAÜN Game Jam başvuru kodu", ciphertext },
    });
  });
  if (demoEnabled()) return code;
}

export async function submitApplication(input: z.infer<typeof fieldsInput>, transcript: File, custom: FormData) {
  const db = getDb();
  const tokenHash = digest(input.eventId, input.email, input.code);
  const validToken = (now: Date) => and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.purpose, "applicant_access"),
    eq(authTokens.email, input.email), isNull(authTokens.consumedAt), gt(authTokens.expiresAt, now));
  const [token] = await db.select({ id: authTokens.id }).from(authTokens).where(validToken(new Date()));
  if (!token || !await openForm(db, input.eventId)) throw new DomainError("Kod geçersiz veya başvuru süresi dolmuş.");
  const demo = demoEnabled();
  if (demo && !input.email.endsWith("@students.gamejam.example.test")) throw new DomainError("Demo için örnek adresi ve belgeyi kullan.");
  const bytes = await verifyPdf(transcript);
  if (!bytes) throw new DomainError("En fazla 10 MiB geçerli bir PDF yükle.");
  const variant = demo ? await identifyDemoDocument(bytes) : null;
  if (demo && !variant) throw new DomainError("Ortak demoda sadece bu formdan indirilen deneme PDF’leri kabul edilir.");
  if (!demo && !await scanPrivateFile(bytes)) throw new DomainError("Belge güvenlik taramasından geçemedi.");

  const gpa = await extractGpa(bytes);
  const storageKey = demo ? `demo-transcripts/${variant}/${randomUUID()}.pdf` : `transcripts/${input.eventId}/${randomUUID()}.pdf`;
  if (!demo) await putPrivatePdf(storageKey, bytes);
  try {
    return await db.transaction(async (tx) => {
      await tx.select({ id: events.id }).from(events).where(eq(events.id, input.eventId)).for("share");
      const now = new Date();
      const [consumed] = await tx.update(authTokens).set({ consumedAt: now }).where(validToken(now)).returning({ id: authTokens.id });
      if (!consumed) throw new DomainError("Kod geçersiz veya kullanılmış.");
      const [form, options] = await Promise.all([openForm(tx, input.eventId, now), formOptions(tx, input.eventId)]);
      if (!form || !options.choices.some(({ id }) => id === input.categoryId) || !options.programs.some(({ id }) => id === input.departmentId)) {
        throw new DomainError("Başvuru süresi veya form seçenekleri değişti.");
      }
      const customValues = form.fields.filter((field) => !baseApplicationKeys.has(field.key)).flatMap((field) => {
        const value = customAnswer(field.fieldType, custom.get(`custom.${field.key}`));
        if (!value && !field.required) return [];
        if (!value || !value.success) throw new DomainError(`${field.label} alanını kontrol et.`);
        return [{ fieldId: field.id, value: value.data }];
      });
      const studentNumberHash = studentHash(input.studentNumber);
      const [identity] = await tx.insert(studentIdentities).values({
        studentNumberHash, studentNumberCiphertext: seal(input.studentNumber, "student_number"),
      }).onConflictDoUpdate({ target: studentIdentities.studentNumberHash, set: { studentNumberHash } }).returning({ id: studentIdentities.id });

      const [old] = await tx.select().from(applications).where(and(eq(applications.eventId, input.eventId), eq(applications.studentId, identity.id))).for("update");
      if (old && (old.email !== input.email || !["submitted", "under_review"].includes(old.status))) {
        throw new DomainError("Bu başvuru yeniden gönderilemez.");
      }

      const [quota] = await tx.update(storageQuotas).set({ usedBytes: sql`${storageQuotas.usedBytes} + ${bytes.length}` })
        .where(and(eq(storageQuotas.eventId, input.eventId), sql`${storageQuotas.usedBytes} + ${bytes.length} <= ${storageQuotas.maxBytes}`))
        .returning({ id: storageQuotas.id });
      if (!quota) throw new DomainError("Etkinliğin depolama kotası dolu veya yapılandırılmamış.");

      const [file] = await tx.insert(files).values({
        eventId: input.eventId, bytes: BigInt(bytes.length), storageKey, originalName: "transkript.pdf",
        mimeType: "application/pdf", sha256: createHash("sha256").update(bytes).digest("hex"), access: "private", scanState: "clean",
      }).returning({ id: files.id });
      const values = {
        eventId: input.eventId, formVersionId: form.id, categoryId: input.categoryId, studentId: identity.id,
        email: input.email, fullName: input.fullName, phone: input.phone, departmentId: input.departmentId,
        classYear: input.classYear, gpa, extractedGpa: gpa, transcriptId: file.id, emailVerifiedAt: now, updatedAt: now,
        status: "submitted" as const,
      };
      const [application] = old
        ? await tx.update(applications).set(values).where(eq(applications.id, old.id)).returning({ id: applications.id })
        : await tx.insert(applications).values(values).returning({ id: applications.id });
      if (old) await tx.update(candidateReviews).set({ completedAt: null }).where(eq(candidateReviews.applicationId, old.id));
      if (old) await tx.delete(applicationAnswers).where(eq(applicationAnswers.applicationId, old.id));
      if (customValues.length) await tx.insert(applicationAnswers).values(customValues.map((value) => ({
        ...value, eventId: input.eventId, applicationId: application.id,
      })));
      await tx.insert(outboxMessages).values({
        eventId: input.eventId, recipient: input.email, kind: "application.submitted", dedupeKey: `application:${consumed.id}`, state: "pending",
        payload: { subject: "Game Jam başvurun alındı", ciphertext: seal("Başvurun sisteme kaydedildi. Değerlendirme sonucu e-posta ile bildirilecektir.", "outbox") },
      });
      return { id: application.id, gpa };
    });
  } catch (error) {
    if (!demo) await deletePrivateFile(storageKey).catch(() => undefined);
    throw error;
  }
}
