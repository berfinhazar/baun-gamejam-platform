"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { DomainError } from "../events/service";
import { pickFile, storeImage, withStoredFiles } from "../delivery/files";
import { eventZone } from "../events/guard";
import { localized } from "../events/time";
import { getActor } from "../identity/access";
import { canAccess } from "../identity/policy";
import { manageResource, resources } from "./resources";
import { checkIn, generateTeams, operations, publishTeams, runOperation } from "./service";

export async function operate(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const scope = z.uuid().safeParse(form.get("eventId"));
  if (!actor || !scope.success || !canAccess(actor, { kind: "event", eventId: scope.data })) return "Bu etkinliği yönetme yetkin yok.";
  const payload = operations.safeParse(localized(form, await eventZone(scope.data)));
  if (!payload.success) return "Alanları kontrol et. Tutarı 1250,50 biçiminde yaz.";
  const logo = payload.data.task === "sponsor" ? pickFile(form.get("logo")) : null;
  try {
    await withStoredFiles(async (keep) => runOperation(actor.userId, scope.data, payload.data,
      logo ? await keep(storeImage(logo, scope.data, "sponsor", "logo")) : undefined));
    revalidatePath(`/panel/etkinlikler/${scope.data}`, "layout");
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
    // Her kategorinin sayısı "category.<id>" alanında gelir; 0 olanlar dağılıma katılmaz.
    const requirements = z.array(z.object({ categoryId: z.uuid(), quantity: z.coerce.number().int().min(0).max(30) })).max(30)
      .parse([...form].filter(([key]) => key.startsWith("category.")).map(([key, quantity]) => ({ categoryId: key.slice(9), quantity })))
      .filter(({ quantity }) => quantity > 0);
    if (!requirements.length) return "En az bir kategoriye kişi sayısı gir.";
    await generateTeams(actor.userId, scope.data, count.data, requirements);
    revalidatePath(`/panel/etkinlikler/${scope.data}/takimlar`);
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
    revalidatePath(`/panel/etkinlikler/${input.data.eventId}/takimlar`);
    return "Takımlar yayınlandı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Takımlar yayınlanamadı.";
  }
}

export async function resourceAction(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const scope = z.uuid().safeParse(form.get("eventId"));
  if (!actor || !scope.success || !canAccess(actor, { kind: "event", eventId: scope.data })) return "Bu etkinliği yönetme yetkin yok.";
  const input = resources.safeParse(localized(form, await eventZone(scope.data)));
  if (!input.success) return "Alanları kontrol et.";
  try {
    await manageResource(actor.userId, scope.data, input.data);
    revalidatePath(`/panel/etkinlikler/${scope.data}/kaynaklar`);
    return "Kayıt tamamlandı.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Kayıt tamamlanamadı.";
  }
}
