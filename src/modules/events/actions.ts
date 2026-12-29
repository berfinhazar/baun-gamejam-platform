"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getActor } from "../identity/access";
import { canAccess } from "../identity/policy";
import { pickFile, storeImage, withStoredFiles } from "../delivery/files";
import { archiveEvent, contentInput, copyEvent, DomainError, eventInput, saveContent, saveEvent, type ThemeImages } from "./service";
import { fromLocal } from "./time";

const localMoment = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const paletteKeys = ["background", "surface", "text", "accent", "lightBackground", "lightText"] as const;
const fieldNames: Record<string, string> = { title: "ad", slug: "adres kodu", year: "yıl", location: "konum", contactEmail: "iletişim e-postası",
  phases: "aşamalar", categories: "kategoriler", customFields: "ek form alanları", inviteHours: "davet süresi", attendanceThreshold: "devam eşiği",
  quotaMb: "depolama kotası", description: "açıklama", layout: "sayfa düzeni" };

export async function persistEvent(previous: string, data: FormData): Promise<string> {
  void previous;
  const actor = await getActor(await headers());
  if (!actor) return "Oturum aç.";
  const id = data.get("id");
  if (id && !z.uuid().safeParse(id).success) return "Etkinlik geçersiz.";
  if (id ? !canAccess(actor, { kind: "event", eventId: String(id) }) : !actor.systemAdmin) return "Bu işlem için yetkin yok.";
  let next: string;
  try {
    const values = Object.fromEntries(data);
    const zone = String(values.timezone);
    if (zone !== "UTC" && !Intl.supportedValuesOf("timeZone").includes(zone)) return "Saat dilimini kontrol et.";
    const phases = z.array(z.looseObject({ startsAt: localMoment, endsAt: localMoment })).safeParse(JSON.parse(String(values.phases)));
    if (!phases.success) return "Aşama tarihlerini kontrol et.";
    const input = eventInput.safeParse({
      ...values,
      phases: phases.data.map((phase) => ({ ...phase, startsAt: fromLocal(phase.startsAt, zone).toISOString(), endsAt: fromLocal(phase.endsAt, zone).toISOString() })),
      categories: JSON.parse(String(values.categories)), customFields: JSON.parse(String(values.customFields)),
      palette: Object.fromEntries(paletteKeys.map((key) => [key, values[`palette.${key}`]])),
      layout: z.array(z.object({ section: z.string() })).parse(JSON.parse(String(values.layout))).map(({ section }) => section),
      publish: values.publish === "on",
    });
    if (!input.success) {
      const paths = input.error.issues.map((issue) => String(issue.path[0]));
      if (paths.includes("palette")) return "Renkler yeterince okunur değil. Yazı ve vurgu, zeminle en az 4,5:1 kontrast sağlamalı.";
      return paths.length && paths[0] !== "undefined" ? `Şu alanları kontrol et: ${[...new Set(paths.map((key) => fieldNames[key] ?? key))].join(", ")}.` : "Yayına almak için görünür bir başvuru aşaması ekle.";
    }
    next = await withStoredFiles(async (keep) => {
      const images: ThemeImages = {};
      if (id) for (const slot of ["logoKey", "coverKey", "backgroundKey"] as const) {
        const file = pickFile(data.get(slot));
        if (file) images[slot] = await keep(storeImage(file, String(id), "theme", slot.replace("Key", "")));
      }
      return saveEvent(actor.userId, input.data, id ? String(id) : undefined, images);
    });
  } catch (error) {
    if (error instanceof SyntaxError) return "Form eksik gönderildi. Sayfayı yenile.";
    return error instanceof DomainError ? error.message : "Etkinlik kaydedilemedi. Tarih, kod ve kota değerlerini kontrol et.";
  }
  redirect(`/panel/etkinlikler/${next}`);
}

export async function publishArchive(previous: string, data: FormData): Promise<string> {
  void previous;
  const actor = await getActor(await headers());
  const id = z.uuid().safeParse(data.get("id"));
  if (!actor || !id.success) return "İşlem yetkisiz veya geçersiz.";
  try {
    await archiveEvent(actor.userId, id.data);
  } catch (error) {
    return error instanceof DomainError ? error.message : "Arşiv oluşturulamadı.";
  }
  redirect("/arsiv");
}

export async function persistContent(_: string, data: FormData): Promise<string> {
  const actor = await getActor(await headers());
  const id = z.uuid().safeParse(data.get("id"));
  if (!actor || !id.success) return "Oturumunu kontrol et.";
  try {
    const input = contentInput.safeParse({ faqs: JSON.parse(String(data.get("faqs"))), people: JSON.parse(String(data.get("people"))) });
    if (!input.success) return "Soru, yanıt ve kişi alanlarını doldur. Aynı kişi aynı görevle bir kez eklenir.";
    await saveContent(actor.userId, id.data, input.data);
    revalidatePath(`/panel/etkinlikler/${id.data}`);
    return "Sayfa içeriği kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Sayfa içeriği kaydedilemedi.";
  }
}

export async function duplicateEvent(_: string, data: FormData): Promise<string> {
  const actor = await getActor(await headers());
  const input = z.object({ id: z.uuid(), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100), year: z.coerce.number().int().min(2000).max(9999) })
    .safeParse(Object.fromEntries(data));
  // Yeni etkinlik oluşturmak sistem yöneticisinin yetkisidir.
  if (!actor?.systemAdmin) return "Etkinlik oluşturma yetkin yok.";
  if (!input.success) return "Adres kodunda küçük harf, rakam ve tire kullan.";
  let next: string;
  try {
    next = await copyEvent(actor.userId, input.data.id, input.data.slug, input.data.year);
  } catch (error) {
    return error instanceof DomainError ? error.message : "Etkinlik kopyalanamadı.";
  }
  redirect(`/panel/etkinlikler/${next}`);
}
