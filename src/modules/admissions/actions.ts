"use server";

import { demoEnabled } from "../identity/demo";
import { after } from "next/server";
import { scoreEvent } from "./ai-scoring";
import { inspectAnswers } from "./assistant";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../db/client";
import { DomainError } from "../events/service";
import { getActor } from "../identity/access";
import { authSettings } from "../identity/auth";
import { clientAddress, consumeSignInAttempt } from "../identity/rate-limit";
import { fieldsInput } from "./form";
import { decideApplication, recordEvidence, respondToInvitation } from "./review";
import { queueStudentCode, submitApplication } from "./service";

const address = z.string().trim().toLowerCase().email().max(254);

async function limit(operation: string, email: string) {
  const request = await headers();
  const ip = clientAddress(request);
  const secret = authSettings().secret;
  return await consumeSignInAttempt(getDb(), secret, operation, ip, 30)
    && await consumeSignInAttempt(getDb(), secret, `${operation}.address`, email, 5);
}

export async function sendCode(_: string, form: FormData) {
  const input = z.object({ eventId: z.uuid(), email: address }).safeParse(Object.fromEntries(form));
  if (!input.success) return "E-posta adresini kontrol et.";
  try {
    if (!await limit("application-code", input.data.email)) return "Çok fazla istek. Daha sonra tekrar dene.";
    const status = await queueStudentCode(input.data.eventId, input.data.email);
    return status === "sent" ? "Kod e-postana gönderildi. Gelen kutunu ve spam klasörünü kontrol et." : "Doğrulama kodu e-posta kuyruğuna alındı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Kod şu anda gönderilemedi.";
  }
}

export async function apply(_: string, form: FormData) {
  const input = fieldsInput.safeParse(Object.fromEntries(form));
  const file = form.get("transcript");
  if (!input.success || !(file instanceof File) || !file.size) return "Başvuru alanlarını ve PDF dosyanı kontrol et.";
  try {
    if (!await limit("application-submit", input.data.email)) return "Çok fazla istek. Daha sonra tekrar dene.";
    const { gpa } = await submitApplication(input.data, file, form);
    const answers = ["motivation", "experience", "tools"].map(key => ({ key, value: form.get("custom." + key) }));
    after(async () => { await inspectAnswers(answers); });
    // The applicant's answer does not wait for the model. A failure here is retried by the background sweep.
    after(() => scoreEvent(input.data.eventId).catch(() => console.error("Yeni başvuru hemen puanlanamadı.")));
    revalidatePath("/hoca");
    revalidatePath("/panel/etkinlikler/" + input.data.eventId + "/basvurular");
    const result = gpa === null ? "Not ortalamanı hoca belgenden kontrol edecek." : "Transkriptten okunan GANO " + gpa.replace(".", ",") + " / 4. Belge onayı bekleniyor.";
    if (demoEnabled()) return "Başvuru kaydedildi. " + (gpa === null ? "Not ortalamanı hoca ayrıca kontrol edecek."
      : "Transkriptten okunan GANO " + gpa.replace(".", ",") + " / 4.");
    return "Başvuru kaydedildi. " + result;
  } catch (error) {
    return error instanceof DomainError ? error.message : "Başvuru kaydedilemedi. Kodunu ve daha önce gönderdiğin başvuruyu kontrol et.";
  }
}

const reviewInput = z.object({ eventId: z.uuid(), applicationId: z.uuid(), reason: z.string().trim().min(3).max(1500) });

export async function reviewEvidence(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = reviewInput.extend({ transcriptId: z.uuid(), confirmedGpa: z.string().max(12), decision: z.enum(["verified", "additional_evidence"]) }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "İşlem veya gerekçe geçersiz.";
  try {
    const { eventId, applicationId, reason, decision } = input.data;
    await recordEvidence(actor.userId, eventId, applicationId, decision === "verified", reason, input.data.transcriptId, input.data.confirmedGpa);
    revalidatePath(`/panel/etkinlikler/${eventId}/basvurular`);
    return "Öğrencilik incelemesi kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "İnceleme kaydedilemedi.";
  }
}

export async function decide(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = reviewInput.extend({ decision: z.enum(["accepted", "rejected", "waitlisted"]) }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "İşlem veya gerekçe geçersiz.";
  try {
    const { eventId, applicationId, reason, decision } = input.data;
    await decideApplication(actor.userId, eventId, applicationId, decision, reason);
    revalidatePath(`/panel/etkinlikler/${eventId}/basvurular`);
    return "Karar kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Karar kaydedilemedi.";
  }
}

export async function respond(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({ invitationId: z.uuid(), response: z.enum(["yes", "no"]) }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Davet geçersiz.";
  try {
    await respondToInvitation(actor.userId, input.data.invitationId, input.data.response === "yes");
    revalidatePath("/panel/davetler");
    return "Yanıt kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Yanıt kaydedilemedi.";
  }
}
