import { z } from "zod";
import { csv } from "../../../../modules/admissions/csv";
import { reportPdf } from "../../../../modules/delivery/pdf";
import { getActor } from "../../../../modules/identity/access";
import { eventReport, sections } from "../../../../modules/operations/statistics";
import { workbook } from "../../../../modules/operations/xlsx";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request.headers);
  if (!actor) return new Response(null, { status: 401 });
  const result = z.uuid().safeParse((await params).id);
  if (!result.success) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const report = await eventReport(actor, result.data, query.get("bolum"), query.get("q"));
  if (!report) return new Response(null, { status: 404 });
  const format = query.get("bicim");
  const file = (extension: string) => ({ "Content-Disposition": `attachment; filename="etkinlik-raporu.${extension}"`, "Cache-Control": "private, no-store" });
  const header = ["Bölüm", "Gösterge", "Ayrıntı", "Değer"];
  if (format === "xlsx") {
    const table = [header, ...report.rows.map((row) => [sections[row.section], row.metric, row.label, Number(row.value)])];
    return new Response(Buffer.from(workbook("Etkinlik raporu", table, [24, 34, 44, 16])), { headers: { ...file("xlsx"),
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
  }
  if (format === "pdf") {
    const groups = Object.entries(sections).map(([key, title]) => ({ title,
      rows: report.rows.filter(({ section }) => section === key).map((row) => [row.metric, row.label, row.value.replace(".", ",")]) })).filter(({ rows }) => rows.length);
    return new Response(Buffer.from(await reportPdf(`${report.event.title} · Etkinlik raporu`, groups)), { headers: { ...file("pdf"), "Content-Type": "application/pdf" } });
  }
  const rows = [header, ...report.rows.map((row) => [sections[row.section], row.metric, row.label, row.value.replace(".", ",")])];
  return new Response("\uFEFF" + rows.map((row) => row.map(csv).join(";")).join("\r\n"), { headers: { ...file("csv"), "Content-Type": "text/csv; charset=utf-8" } });
}
