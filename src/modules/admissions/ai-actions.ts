"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DomainError } from "../events/service";
import { getActor } from "../identity/access";
import { drainAssessments, queueAssessments } from "./ai-scoring";
import { decideApplications, retryAcceptanceMail } from "./review";

const listPath = (eventId: string) => `/panel/etkinlikler/${eventId}/siralama`;

export async function startScoring(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const eventId = z.uuid().safeParse(form.get("eventId"));
  if (!actor || !eventId.success) return "Etkinlik veya oturum geçersiz.";
  try {
    const total = await queueAssessments(actor.userId, eventId.data);
    after(() => drainAssessments(eventId.data));
    revalidatePath(listPath(eventId.data));
    return total ? `${total} başvuru puanlama sırasına alındı.` : "Puanlanacak yeni başvuru yok.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Puanlama başlatılamadı.";
  }
}

export async function decideSelected(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({
    eventId: z.uuid(), ids: z.array(z.uuid()).min(1).max(300),
    decision: z.enum(["accepted", "waitlisted", "rejected"]), reason: z.string().trim().min(3).max(1500),
  }).safeParse({ eventId: form.get("eventId"), ids: form.getAll("aday"), decision: form.get("decision"), reason: form.get("reason") });
  if (!actor || !input.success) return "En az bir aday seç, kararı ve gerekçeyi yaz.";
  const { eventId, ids, decision, reason } = input.data;
  try {
    const total = await decideApplications(actor.userId, eventId, ids, decision, reason);
    revalidatePath(listPath(eventId));
    revalidatePath(`/panel/etkinlikler/${eventId}/basvurular`);
    return decision === "accepted" ? `${total} aday kabul edildi. Kabul e-postaları gönderim sırasında.`
      : `${total} aday ${decision === "waitlisted" ? "yedeğe alındı" : "reddedildi"}. Bilgilendirme e-postaları gönderim sırasında.`;
  } catch (error) {
    return error instanceof DomainError ? error.message : "Kararlar kaydedilemedi.";
  }
}

export async function retryMail(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({ eventId: z.uuid(), applicationId: z.uuid() }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "İşlem geçersiz.";
  try {
    await retryAcceptanceMail(actor.userId, input.data.eventId, input.data.applicationId);
    revalidatePath(listPath(input.data.eventId));
    return "E-posta yeniden sıraya alındı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "E-posta sıraya alınamadı.";
  }
}
