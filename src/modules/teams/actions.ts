"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { DomainError } from "../events/service";
import { getActor } from "../identity/access";
import { change, changeMembership } from "./service";

export async function changeTeam(_: string, form: FormData) {
  const actor = await getActor(await headers());
  const input = change.safeParse(Object.fromEntries(form));
  if (!actor || !input.success) return "Katılımcıyı ve takımı seç, en az 5 karakterlik gerekçe yaz.";
  try {
    await changeMembership(actor.userId, input.data);
    revalidatePath(`/panel/etkinlikler/${input.data.eventId}/takimlar`);
    return "Takım değişikliği kaydedildi.";
  } catch (error) {
    return error instanceof DomainError ? error.message : "Takım değişikliği kaydedilemedi.";
  }
}
