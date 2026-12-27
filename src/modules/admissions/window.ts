import { and, eq, gt, or } from "drizzle-orm";
import { eventPhases, events } from "../../db/schema";
import { demoEnabled } from "../identity/demo";

const courseId = "c0de0000-0000-4000-8000-000000000100";
const courseSlug = "demo-basvuru";

export function courseForm(event: { id: string; slug: string }) {
  return demoEnabled() && event.id === courseId && event.slug === courseSlug;
}

// Only the isolated course form stays open after the seeded practice week.
export function beforeApplicationEnd(now: Date) {
  const beforeEnd = gt(eventPhases.endsAt, now);
  return demoEnabled()
    ? or(beforeEnd, and(eq(events.id, courseId), eq(events.slug, courseSlug)))
    : beforeEnd;
}
