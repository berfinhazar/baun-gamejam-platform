import { PDFDocument } from "pdf-lib";

const lines = {
  a: "GNO 3.25",
  b: "DNO: 3.70     GANO: 2,84 / 4,00",
  c: "DNO: 3.60",
};
export function isDemoVariant(value: unknown): value is keyof typeof lines {
  return typeof value === "string" && Object.hasOwn(lines, value);
}

export async function identifyDemoDocument(bytes: Buffer) {
  for (const key of ["a", "b", "c"] as const) if (bytes.equals(await demoDocument(key))) return key;
  return null;
}

export async function demoDocument(variant: keyof typeof lines = "a") {
  const doc = await PDFDocument.create();
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));
  const page = doc.addPage([595, 842]);
  page.drawText("BAUN GAME JAM  /  DEMO", { x: 48, y: 760, size: 22 });
  page.drawText("Ornek transkript - resmi belge degildir", { x: 48, y: 704, size: 16 });
  page.drawText("Bilgisayar Muhendisligi   /   2. sinif   /   " + lines[variant], { x: 48, y: 650, size: 14 });
  return Buffer.from(await doc.save());
}
