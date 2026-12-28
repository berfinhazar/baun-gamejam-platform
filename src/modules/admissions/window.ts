import { and, eq, gt, or } from "drizzle-orm";
import { eventPhases, events } from "../../db/schema";
import { courseId, demoEnabled } from "../identity/demo";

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
