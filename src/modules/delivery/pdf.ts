import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFPage } from "pdf-lib";

/** Türkçe karakterleri içeren gömülü yazı tipiyle boş belge. */
export async function turkishPdf() {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await readFile(process.env.CERTIFICATE_FONT_PATH ?? "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), { subset: true });
  return { pdf, font };
}

export async function reportPdf(title: string, sections: { title: string; rows: string[][] }[]) {
  const { pdf, font } = await turkishPdf();
  pdf.setTitle(title);
  const columns = [48, 208, 448];
  const widths = [150, 230, 98];
  let page: PDFPage = pdf.addPage([595, 842]);
  let y = 786;
  const wrap = (text: string, size: number, width: number) => {
    const lines = [""];
    for (const word of text.replace(/\s+/g, " ").split(" ")) {
      let rest = word;
      const next = lines.at(-1) ? `${lines.at(-1)} ${rest}` : rest;
      if (font.widthOfTextAtSize(next, size) <= width) { lines[lines.length - 1] = next; continue; }
      if (lines.at(-1)) lines.push("");
      while (font.widthOfTextAtSize(rest, size) > width) {
        let length = rest.length - 1;
        while (length > 1 && font.widthOfTextAtSize(rest.slice(0, length), size) > width) length--;
        lines[lines.length - 1] = rest.slice(0, length);
        lines.push("");
        rest = rest.slice(length);
      }
      lines[lines.length - 1] = rest;
    }
    return lines;
  };
  const room = (height: number) => { if (y - height < 56) { page = pdf.addPage([595, 842]); y = 786; } };
  for (const line of wrap(title, 18, 500)) { page.drawText(line, { x: 48, y, size: 18, font }); y -= 24; }
  for (const section of sections) {
    room(60);
    y -= 14;
    page.drawText(section.title, { x: 48, y, size: 13, font, color: rgb(0.35, 0.16, 0.6) });
    y -= 20;
    for (const row of section.rows) {
      const cells = row.map((value, index) => wrap(value, 9, widths[index]));
      const height = Math.max(...cells.map((lines) => lines.length)) * 12 + 5;
      room(height);
      cells.forEach((lines, index) => lines.forEach((line, offset) => page.drawText(line, { x: columns[index], y: y - offset * 12, size: 9, font })));
      y -= height;
      page.drawLine({ start: { x: 48, y: y + 11 }, end: { x: 547, y: y + 11 }, thickness: 0.4, color: rgb(0.8, 0.8, 0.8) });
    }
  }
  const pages = pdf.getPages();
  pages.forEach((item, index) => item.drawText(`${index + 1} / ${pages.length}`, { x: 505, y: 30, size: 8, font }));
  return pdf.save();
}
