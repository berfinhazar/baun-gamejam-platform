import { PDFDocument } from "pdf-lib";

export async function demoDocument() {
  const doc = await PDFDocument.create();
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));
  const page = doc.addPage([595, 842]);
  page.drawText("BAUN GAME JAM  /  DEMO", { x: 48, y: 760, size: 22 });
  page.drawText("Ornek transkript - resmi belge degildir", { x: 48, y: 704, size: 16 });
  page.drawText("Bilgisayar Muhendisligi   /   2. sinif   /   GNO 3.25", { x: 48, y: 650, size: 14 });
  return Buffer.from(await doc.save());
}
