import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../../db/client";
import { applications, departments, eventCategories, faculties } from "../../../../db/schema";
import { csv } from "../../../../modules/admissions/csv";
import { getActor } from "../../../../modules/identity/access";
import { canAccess } from "../../../../modules/identity/policy";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request.headers);
  if (!actor) return new Response(null, { status: 401 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) {
    return new Response(null, { status: 404 });
  }
  const rows = await getDb().select({
    name: applications.fullName, faculty: faculties.name, department: departments.name,
    year: applications.classYear, gpa: applications.gpa, category: eventCategories.label, status: applications.status,
  }).from(applications).innerJoin(departments, eq(departments.id, applications.departmentId))
    .innerJoin(faculties, eq(faculties.id, departments.facultyId))
    .innerJoin(eventCategories, eq(eventCategories.id, applications.categoryId))
    .where(eq(applications.eventId, id)).orderBy(applications.fullName, applications.id);
  const table = [
    ["Ad soyad", "Fakülte", "Bölüm", "Sınıf", "GNO", "Kategori", "Durum"],
    ...rows.map(row => [row.name, row.faculty, row.department, row.year, row.gpa ?? "İnceleme bekliyor", row.category, row.status]),
  ];
  return new Response("\uFEFF" + table.map(row => row.map(csv).join(";")).join("\r\n"), { headers: {
    "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="adaylar.csv"',
    "Cache-Control": "private, no-store",
  } });
}
