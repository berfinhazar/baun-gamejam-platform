import { count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../../db/client";
import { applications, attendance, budgetCategories, budgetEntries, eventCategories, submissions, trainingSessions } from "../../../../db/schema";
import { getActor } from "../../../../modules/identity/access";
import { canAccess } from "../../../../modules/identity/policy";

function csv(value: string | number) {
  const text = String(value);
  const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request.headers);
  if (!actor) return new Response(null, { status: 401 });
  const result = z.uuid().safeParse((await params).id);
  if (!result.success || !canAccess(actor, { kind: "event", eventId: result.data })) return new Response(null, { status: 404 });
  const id = result.data;
  const db = getDb();
  const [candidates, attendanceSummary, [training], [delivery], finance] = await Promise.all([
    db.select({ category: eventCategories.label, status: applications.status, count: count() }).from(applications)
      .innerJoin(eventCategories, eq(applications.categoryId, eventCategories.id)).where(eq(applications.eventId, id))
      .groupBy(eventCategories.label, applications.status),
    db.select({ status: attendance.status, count: count() }).from(attendance).where(eq(attendance.eventId, id)).groupBy(attendance.status),
    db.select({ count: count(), minutes: sql<string>`coalesce(sum(${trainingSessions.plannedMinutes}), 0)` })
      .from(trainingSessions).where(eq(trainingSessions.eventId, id)),
    db.select({ count: count(), games: sql<string>`count(distinct ${submissions.gameId})` }).from(submissions).where(eq(submissions.eventId, id)),
    db.select({ direction: budgetCategories.direction, total: sql<string>`coalesce(sum(${budgetEntries.amountMinor}), 0)` })
      .from(budgetEntries).innerJoin(budgetCategories, eq(budgetCategories.id, budgetEntries.categoryId))
      .where(eq(budgetEntries.eventId, id)).groupBy(budgetCategories.direction),
  ]);
  const rows = [
    ["Bölüm", "Tür", "Durum", "Değer"],
    ...candidates.map((row) => ["Başvuru", row.category, row.status, row.count]),
    ...attendanceSummary.map((row) => ["Yoklama", row.status, "", row.count]),
    ["Eğitim", "Oturum", "", training.count], ["Eğitim", "Planlanan dakika", "", training.minutes],
    ["Yarışma", "Toplam sürüm", "", delivery.count], ["Yarışma", "Oyun", "", delivery.games],
    ...finance.map((row) => ["Bütçe", row.direction, "Küçük para birimi", row.total]),
  ];
  return new Response("\uFEFF" + rows.map((row) => row.map(csv).join(";")).join("\r\n"), { headers: {
    "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="etkinlik-raporu.csv"',
    "Cache-Control": "private, no-store",
  } });
}
