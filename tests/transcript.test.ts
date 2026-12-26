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
