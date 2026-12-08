import type { eventRoles } from "../../db/schema";

type EventRole = typeof eventRoles.$inferSelect.role;

export interface Principal {
  userId: string;
  systemAdmin: boolean;
  roles: readonly { eventId: string; role: EventRole }[];
}

export type Resource =
  | { kind: "system" }
  | { kind: "profile"; ownerId: string }
  | { kind: "event"; eventId: string }
  | { kind: "application" | "payout"; eventId: string; ownerId: string | null }
  | { kind: "jury-review"; eventId: string; ownerId: string; finalized: boolean }
  | { kind: "team"; eventId: string; activeMember: boolean };

export function canAccess(actor: Principal, resource: Resource): boolean {
  if (resource.kind === "system") return actor.systemAdmin;
  if (resource.kind === "profile") return actor.userId === resource.ownerId;

  const roles = actor.roles.filter(({ eventId }) => eventId === resource.eventId).map(({ role }) => role);
  const organizer = roles.includes("organizer");

  switch (resource.kind) {
    case "event":
      return organizer;
    case "application":
      return organizer || (roles.includes("applicant") && actor.userId === resource.ownerId);
    case "payout":
      return organizer || (actor.userId === resource.ownerId && (roles.includes("instructor") || roles.includes("assistant")));
    case "jury-review":
      return roles.includes("juror") && actor.userId === resource.ownerId && !resource.finalized;
    case "team":
      return resource.activeMember && roles.includes("participant");
  }
}
