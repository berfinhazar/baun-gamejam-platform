import { PDFDocument } from "pdf-lib";
import { expect, it } from "vitest";
import { extractGpa, transcriptGpa } from "../src/modules/admissions/transcript";
import { demoDocument, identifyDemoDocument } from "../src/modules/admissions/demo-document";
import { verifyPdf, maxTranscript } from "../src/modules/delivery/storage";

it("genel ortalama ile dönem ortalamasını ayırır", () => {
  expect(transcriptGpa("DNO 3.55  Genel Not Ortalaması (GANO): 2,82 / 4,00")).toBe("2.82");
  expect(transcriptGpa("AGNO: 0,00\nGANO 0.00")).toBe("0");
  expect(transcriptGpa("Cumulative GPA: 4.00")).toBe("4");
  for (const text of ["", "DNO: 3.20", "GANO 3.50\nGNO 3.45", "GANO 4.12", "GNO 3.40 / 100", "GANO 2.12345", "GANO 97.00", "GANO:\n3.10"]) {
    expect(transcriptGpa(text)).toBeNull();
  }
});

/** Label positions of an e-Devlet transcript with invented values. */
async function officialLayout(options: { header?: string; last?: string; extra?: [string, number, number][] } = {}) {
  const doc = await PDFDocument.create();
  const draw = (rows: [string, number, number][]) => {
    const page = doc.addPage([595, 842]);
    for (const [text, x, y] of rows) page.drawText(text, { x, y, size: 7 });
  };
  draw([
    ["Genel Not Ortalamasi", 320, 700], ["(Cumulative GPA)", 320, 691], [options.header ?? ":3.17", 420, 695.5],
    ["Mezuniyet Tarihi", 320, 676], ["(Graduation Date)", 320, 667], [":-", 420, 671.5], ...(options.extra ?? []),
  ]);
  draw([
    ["DNO:", 300, 300], ["(SPA)", 322, 300], ["3.55", 350, 300],
    ["GNO:", 300, 291], ["(CGPA)", 322, 291], [options.last ?? "3.17", 350, 291],
  ]);
  draw([
    ["AA", 60, 709], ["4.00", 300, 709],
    ["DNO: Donem Not Ortalamasi (Semester Point Average)", 60, 700],
    ["GNO: Genel Not Ortalamasi (Cumulative Grade Point Average)", 60, 691],
  ]);
  return Buffer.from(await doc.save());
}

it("e-Devlet düzeninde değeri etiketin konumuna göre bulur, çelişkide tahmin yürütmez", async () => {
  expect(await extractGpa(await officialLayout())).toBe("3.17");
  expect(await extractGpa(await officialLayout({ last: "3.10" }))).toBeNull();
  expect(await extractGpa(await officialLayout({ header: ":81.40" }))).toBeNull();
  // The empty header must not borrow the number of another field.
  expect(await extractGpa(await officialLayout({ header: ":-", extra: [["Toplam AKTS", 440, 700], ["2.40", 500, 700]] }))).toBe("3.17");
}, 30000);

it("üç gerçek PDF bayt dizisini ayrı süreçte okur ve sahte PDF’yi reddeder", async () => {
  expect(await extractGpa(await demoDocument("a"))).toBe("3.25");
  expect(await extractGpa(await demoDocument("b"))).toBe("2.84");
  expect(await extractGpa(await demoDocument("c"))).toBeNull();
  const forged = Buffer.from("%PDF-1.7 GANO: 4.00");
  expect(await identifyDemoDocument(forged)).toBeNull();
  await expect(extractGpa(forged)).rejects.toThrow("PDF okunamadı");
}, 30000);

it("PDF imzası, boyutu ve MIME türü zorunludur", async () => {
  expect(await verifyPdf(new File(["sahte belge"], "a.pdf", {type:"application/pdf"}))).toBeNull();
  expect(await verifyPdf(new File(["%PDF-1.7"], "a.pdf", {type:"text/plain"}))).toBeNull();
  expect(await verifyPdf(new File([new Uint8Array(maxTranscript + 1)], "a.pdf", {type:"application/pdf"}))).toBeNull();
});
