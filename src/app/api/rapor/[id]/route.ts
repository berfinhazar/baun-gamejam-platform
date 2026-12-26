import { z } from "zod";
import { csv } from "../../../../modules/admissions/csv";
import { getActor } from "../../../../modules/identity/access";
import { eventReport, sections } from "../../../../modules/operations/statistics";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request.headers);
  if (!actor) return new Response(null, { status: 401 });
  const result = z.uuid().safeParse((await params).id);
  if (!result.success) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const report = await eventReport(actor, result.data, query.get("bolum"), query.get("q"));
  if (!report) return new Response(null, { status: 404 });
  const rows = [
    ["Bölüm", "Gösterge", "Ayrıntı", "Değer"],
    ...report.rows.map(row => [sections[row.section], row.metric, row.label, row.value.replace(".", ",")]),
  ];
  return new Response("\uFEFF" + rows.map((row) => row.map(csv).join(";")).join("\r\n"), { headers: {
    "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="etkinlik-raporu.csv"',
    "Cache-Control": "private, no-store",
  } });
}
