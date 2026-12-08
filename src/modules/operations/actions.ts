"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { DomainError } from "../events/service";
import { getActor } from "../identity/access";
import { checkIn, generateTeams, operations, publishTeams, runOperation } from "./service";

export async function operate(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const scope = z.uuid().safeParse(form.get("eventId"));
  const payload = operations.safeParse(Object.fromEntries(form));
  if (!actor || !scope.success || !payload.success) return "Alanları, tarih biçimini ve oturumunu kontrol et.";
  try {
    await runOperation(actor.userId, scope.data, payload.data);
    revalidatePath(`/panel/etkinlikler/${scope.data}/operasyon`);
    return "Kayıt tamamlandı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Kayıt tamamlanamadı.";
  }
}

export async function attendanceAction(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({ windowId: z.uuid(), signature: z.string().length(64) }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Oturum veya yoklama bağlantısı geçersiz.";
  try {
    await checkIn(actor.userId, input.data.windowId, input.data.signature);
    return "Yoklama kaydın alındı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Yoklama kaydedilemedi.";
  }
}

export async function prepareTeams(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const scope = z.uuid().safeParse(form.get("eventId"));
  const count = z.coerce.number().int().positive().max(100).safeParse(form.get("teamCount"));
  if (!actor || !scope.success || !count.success) return "Takım sayısını ve oturumunu kontrol et.";
  try {
    const requirements = z.array(z.object({ categoryId: z.uuid(), quantity: z.number().int().positive().max(30) })).min(1).max(20)
      .refine((rows) => new Set(rows.map(({ categoryId }) => categoryId)).size === rows.length)
      .parse(JSON.parse(String(form.get("requirements"))));
    await generateTeams(actor.userId, scope.data, count.data, requirements);
    revalidatePath(`/panel/etkinlikler/${scope.data}/operasyon`);
    return "Takım ön izlemesi oluşturuldu.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Dağılım verilerini kontrol et.";
  }
}

export async function finalizeTeams(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = z.object({ eventId: z.uuid(), generationId: z.uuid() }).safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Takım ön izlemesi geçersiz.";
  try {
    await publishTeams(actor.userId, input.data.eventId, input.data.generationId);
    revalidatePath(`/panel/etkinlikler/${input.data.eventId}/operasyon`);
    return "Takımlar yayınlandı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Takımlar yayınlanamadı.";
  }
}
