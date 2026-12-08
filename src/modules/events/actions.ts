"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getActor } from "../identity/access";
import { archiveEvent, DomainError, eventInput, saveEvent } from "./service";

export async function persistEvent(previous: string, data: FormData): Promise<string> {
  void previous;
  const actor = await getActor(await headers());
  if (!actor) return "Oturum aç.";
  const id = data.get("id");
  if (id && !z.uuid().safeParse(id).success) return "Etkinlik geçersiz.";
  let next: string;
  try {
    const values = Object.fromEntries(data);
    const input = eventInput.safeParse({
      ...values,
      phases: JSON.parse(String(values.phases)), categories: JSON.parse(String(values.categories)),
      customFields: JSON.parse(String(values.customFields)), palette: JSON.parse(String(values.palette)),
      publish: values.publish === "on",
    });
    if (!input.success) return `Ayarları kontrol et. ${input.error.issues.map((issue) => issue.path.join(".")).join(", ")}`;
    next = await saveEvent(actor.userId, input.data, id ? String(id) : undefined);
  } catch (error) {
    if (error instanceof SyntaxError) return "JSON alanlarının biçimi geçersiz.";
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
