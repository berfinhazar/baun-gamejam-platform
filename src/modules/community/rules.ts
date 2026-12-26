import { z } from "zod";
import type { Principal } from "../identity/policy";

export function privileges(actor: Principal | null, eventId: string) {
  const roles = actor?.roles.filter(role => role.eventId === eventId).map(row => row.role) ?? [];
  const moderator = roles.includes("organizer");
  const participant = roles.includes("participant");
  return { moderator, participant, contribute: participant || moderator, member: roles.some(role => role !== "applicant") };
}

export function visible(actor: Principal | null, post: {
  eventId: string; visibility: "event" | "public"; state: "pending" | "published" | "hidden";
}) {
  const { moderator, member } = privileges(actor, post.eventId);
  return moderator || (post.state === "published" && (member || post.visibility === "public"));
}

export const counts = z.object({
  concept: z.coerce.number().int().min(0).max(8),
  color: z.coerce.number().int().min(0).max(8),
  sentence: z.coerce.number().int().min(0).max(8),
}).refine(row => row.concept + row.color + row.sentence > 0);

export const labels = { concept: "Kavram", color: "Renk", sentence: "Cümle" };
export const validators = {
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  concept: z.string().trim().min(1).max(80),
  sentence: z.string().trim().min(1).max(500),
};
