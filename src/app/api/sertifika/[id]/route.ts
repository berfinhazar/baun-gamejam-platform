import { and, eq, isNull } from "drizzle-orm";
import { rgb } from "pdf-lib";
import QRCode from "qrcode";
import { z } from "zod";
import { getDb } from "../../../../db/client";
import { awardCategories, awardResults, certificates, certificateTemplates, events, games } from "../../../../db/schema";
import { turkishPdf } from "../../../../modules/delivery/pdf";
import { getActor } from "../../../../modules/identity/access";
import { authSettings } from "../../../../modules/identity/auth";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request.headers);
  if (!actor) return new Response(null, { status: 401 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404 });
  const [row] = await getDb().select({
    name: certificates.displayName, code: certificates.verificationCode, label: certificateTemplates.label,
    event: events.title, date: certificates.issuedAt, rank: awardResults.rank, category: awardCategories.name, game: games.title,
  }).from(certificates).innerJoin(certificateTemplates, eq(certificateTemplates.id, certificates.templateId))
    .innerJoin(events, eq(events.id, certificates.eventId))
    .leftJoin(awardResults, eq(awardResults.id, certificates.awardResultId)).leftJoin(awardCategories, eq(awardCategories.id, awardResults.awardId))
    .leftJoin(games, eq(games.id, awardResults.gameId)).where(and(eq(certificates.id, id.data),
      eq(certificates.userId, actor.userId), isNull(certificates.revokedAt)));
  if (!row) return new Response(null, { status: 404 });

  try {
    const { pdf, font } = await turkishPdf();
    const page = pdf.addPage([842, 595]);
    page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderWidth: 3, borderColor: rgb(0.12, 0.38, 0.32) });
    const heading = (text: string, y: number, size: number) => {
      while (font.widthOfTextAtSize(text, size) > 720 && size > 9) size -= 1;
      page.drawText(text, { x: 55, y, size, font, maxWidth: 720 });
    };
    heading("Balıkesir Üniversitesi · Game Jam", 507, 20);
    heading(row.label, 424, 34);
    heading(row.name, 347, 32);
    heading(row.event, 283, 20);
    if (row.rank) heading(`${row.category} · ${row.rank}. · ${row.game}`, 246, 16);
    heading(`Düzenlenme: ${row.date.toISOString().slice(0, 10)}`, 199, 14);
    heading(`Belge no: ${row.code}`, 172, 14);
    const url = new URL(`/sertifika/${row.code}`, authSettings().origin);
    const qr = await pdf.embedPng(await QRCode.toDataURL(url.toString()));
    page.drawImage(qr, { x: 55, y: 56, width: 94, height: 94 });
    return new Response(Buffer.from(await pdf.save()), { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="baun-gamejam-sertifika.pdf"',
      "Cache-Control": "private, no-store",
    } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
